import "server-only";
import { createHash } from "node:crypto";
import { env } from "@/lib/env";
import type { Oferta } from "./garimpo";

/**
 * API oficial de Afiliados da Shopee (Open API, GraphQL).
 * Credenciais: SHOPEE_AFFILIATE_APP_ID e SHOPEE_AFFILIATE_SECRET (painel de afiliada → Open API).
 */
const ENDERECO = "https://open-api.affiliate.shopee.com.br/graphql";

export function temApiShopee() {
  return Boolean(process.env.SHOPEE_AFFILIATE_APP_ID && process.env.SHOPEE_AFFILIATE_SECRET);
}

type Resposta<T> = { data?: T; errors?: { message: string; extensions?: { code?: number } }[] };

const esperar = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

/**
 * Faz uma consulta assinada. A Shopee devolve "System Error" (código 10000) de vez em quando,
 * mesmo para consultas certas: nesse caso tenta de novo algumas vezes, com uma pausa.
 */
export async function consultar<T>(query: string, variables?: Record<string, unknown>, tentativas = 4): Promise<T> {
  const app = env("SHOPEE_AFFILIATE_APP_ID");
  const segredo = env("SHOPEE_AFFILIATE_SECRET");
  let ultimoErro = "sem resposta";
  for (let i = 0; i < tentativas; i++) {
    if (i) await esperar(1200 * i);
    const corpo = JSON.stringify(variables ? { query, variables } : { query });
    const momento = Math.floor(Date.now() / 1000);
    const assinatura = createHash("sha256").update(`${app}${momento}${corpo}${segredo}`).digest("hex");
    try {
      const r = await fetch(ENDERECO, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `SHA256 Credential=${app}, Timestamp=${momento}, Signature=${assinatura}`,
        },
        body: corpo,
        cache: "no-store",
        signal: AbortSignal.timeout(20_000),
      });
      const json = (await r.json()) as Resposta<T>;
      if (json.data && !json.errors?.length) return json.data;
      const erro = json.errors?.[0];
      ultimoErro = erro?.message ?? `HTTP ${r.status}`;
      // erro de consulta (campo errado, credencial) não melhora tentando de novo
      if (erro?.extensions?.code && erro.extensions.code !== 10000) break;
    } catch (e) {
      ultimoErro = e instanceof Error ? e.message : String(e);
    }
  }
  throw new Error(`API da Shopee: ${ultimoErro}`);
}

const CAMPOS_OFERTA = `itemId shopId productName shopName priceMin priceMax priceDiscountRate
  commissionRate sellerCommissionRate shopeeCommissionRate commission sales ratingStar
  imageUrl productLink offerLink productCatIds`;

/** Ordem da busca na API: 1 relevância, 2 mais vendidos, 5 maior comissão. */
export type OrdemApi = 1 | 2 | 5;

/** Uma página de produtos com oferta de afiliado para uma palavra-chave. */
export async function buscarOfertas(palavra: string, ordem: OrdemApi, pagina = 1, limite = 50) {
  const dados = await consultar<{ productOfferV2: { nodes: Oferta[]; pageInfo: { hasNextPage: boolean } } }>(
    `query($k:String,$s:Int,$p:Int,$l:Int){productOfferV2(keyword:$k,sortType:$s,page:$p,limit:$l){nodes{${CAMPOS_OFERTA}} pageInfo{hasNextPage}}}`,
    { k: palavra, s: ordem, p: pagina, l: limite },
  );
  return { ofertas: dados.productOfferV2.nodes ?? [], temMais: Boolean(dados.productOfferV2.pageInfo?.hasNextPage) };
}

/** A oferta de um produto só, pelo código do item (o que vem no link da Shopee). */
export async function ofertaDoItem(itemId: string): Promise<Oferta | null> {
  // o tipo Int64 da Shopee não aceita o número em "variables": vai escrito na consulta (só dígitos)
  if (!/^\d{1,20}$/.test(itemId)) return null;
  const dados = await consultar<{ productOfferV2: { nodes: Oferta[] } }>(
    `query{productOfferV2(itemId:${itemId},limit:1){nodes{${CAMPOS_OFERTA}}}}`,
  );
  return dados.productOfferV2.nodes?.[0] ?? null;
}
