import { z } from "zod";
import { NICHOS, OUTROS, classificarNicho } from "@/lib/nichos";

/**
 * Regras do garimpo automático (sem acesso à rede: dá para testar sozinho).
 * A busca em si fica em ./api.ts e a gravação em ./executar.ts.
 */

/** Um produto como a API de Afiliados devolve (números chegam como texto). */
export type Oferta = {
  itemId: number;
  shopId: number;
  productName: string;
  shopName?: string | null;
  priceMin?: string | null;
  priceMax?: string | null;
  priceDiscountRate?: number | null;
  commissionRate?: string | null;
  sellerCommissionRate?: string | null;
  shopeeCommissionRate?: string | null;
  commission?: string | null;
  sales?: number | null;
  ratingStar?: string | null;
  imageUrl?: string | null;
  productLink?: string | null;
  offerLink?: string | null;
  productCatIds?: number[] | null;
};

const lista = (max: number, tamanho: number) =>
  z.preprocess(
    (v) => (typeof v === "string" ? v.split(/[\n,;]+/) : v),
    z
      .array(z.string())
      .transform((xs) => [...new Set(xs.map((x) => x.trim().replace(/\s+/g, " ")).filter((x) => x.length >= 2))])
      .pipe(z.array(z.string().max(tamanho)).max(max)),
  );

/** "1.234,5" → 1234.5; vazio ou inválido → padrão. */
const lerNumero = (v: unknown, padrao?: number) => {
  if (v === "" || v === null || v === undefined) return padrao;
  const t = String(v).trim().replace(/[^\d.,-]/g, "");
  // "4,5" e "1.234,5" (jeito brasileiro); "1.234" é milhar; "4.5" é decimal
  const limpo = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, "") : t;
  const n = typeof v === "number" ? v : limpo ? Number(limpo) : NaN;
  return Number.isFinite(n) ? n : padrao;
};
const num = (min: number, max: number, padrao: number) => z.preprocess((v) => lerNumero(v, padrao), z.number().min(min).max(max));
const numOpcional = (min: number, max: number) =>
  z.preprocess((v) => lerNumero(v), z.number().min(min).max(max).optional());

/** Acima disso o produto quase sempre já tem mais de 200 afiliados (os mais vendidos de cada busca). */
export const VENDAS_MAX_PADRAO = 1000;

export const ConfigGarimpo = z.object({
  palavras: lista(20, 60).refine((xs) => xs.length > 0, "Escreva pelo menos uma palavra para buscar."),
  comissaoMin: num(0, 100, 10),
  vendasMin: num(0, 10_000_000, 50),
  /** Teto de vendas recentes: os campeões de venda já têm centenas de afiliados. 0 = sem teto. */
  vendasMax: num(0, 10_000_000, VENDAS_MAX_PADRAO),
  notaMin: num(0, 5, 4.5),
  precoMin: numOpcional(0, 100_000),
  precoMax: numOpcional(0, 100_000),
  porPalavra: num(1, 30, 10),
  ignorar: lista(30, 40),
  diario: z.preprocess((v) => v === true || v === "on" || v === "1" || v === "true", z.boolean()),
});
export type ConfigGarimpo = z.infer<typeof ConfigGarimpo>;

export const CONFIG_PADRAO: ConfigGarimpo = {
  palavras: ["vestido feminino", "conjunto feminino", "sandália salto", "scarpin", "macacão feminino", "saia midi"],
  comissaoMin: 10,
  vendasMin: 50,
  vendasMax: VENDAS_MAX_PADRAO,
  notaMin: 4.5,
  precoMin: undefined,
  precoMax: undefined,
  porPalavra: 10,
  ignorar: ["infantil", "menina", "menino", "bebê", "kids"],
  diario: false,
};

const numero = (v: string | number | null | undefined) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const duasCasas = (n: number) => Math.round(n * 100) / 100;

/** O produto da API já no formato da tabela "produtos". */
export function ofertaParaProduto(o: Oferta) {
  const preco = numero(o.priceMin);
  const desconto = numero(o.priceDiscountRate);
  const taxa = numero(o.commissionRate);
  const nota = numero(o.ratingStar);
  return {
    origem_id: String(o.itemId),
    loja_id: String(o.shopId),
    titulo: o.productName.replace(/\s+/g, " ").trim().slice(0, 500),
    preco: preco == null ? null : duasCasas(preco),
    preco_original: preco != null && desconto && desconto > 0 && desconto < 100 ? duasCasas(preco / (1 - desconto / 100)) : null,
    comissao_pct: taxa == null ? null : duasCasas(taxa * 100),
    comissao_valor: numero(o.commission) == null ? null : duasCasas(numero(o.commission)!),
    vendas_api: o.sales ?? null,
    avaliacao: nota && nota > 0 ? duasCasas(nota) : null,
    loja: o.shopName?.trim() || null,
    imagem_url: o.imageUrl || null,
    link_produto: o.productLink || `https://shopee.com.br/product/${o.shopId}/${o.itemId}`,
    link_afiliado: o.offerLink || null,
    comissao_loja_pct: numero(o.sellerCommissionRate) == null ? null : duasCasas(numero(o.sellerCommissionRate)! * 100),
  };
}
export type ProdutoDaApi = ReturnType<typeof ofertaParaProduto>;

const normalizar = (t: string) =>
  ` ${t.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ")} `;

/** Por que o produto não entra (ou null se entra). */
export function motivoFora(p: ProdutoDaApi, c: ConfigGarimpo): string | null {
  const titulo = normalizar(p.titulo);
  const proibida = c.ignorar.find((x) => titulo.includes(normalizar(x)));
  if (proibida) return `tem "${proibida}" no nome`;
  if ((p.comissao_pct ?? 0) < c.comissaoMin) return "comissão baixa";
  if ((p.vendas_api ?? 0) < c.vendasMin) return "poucas vendas";
  if (c.vendasMax > 0 && (p.vendas_api ?? 0) > c.vendasMax) return "vendas demais (muitos afiliados)";
  if (c.notaMin > 0 && (p.avaliacao ?? 0) < c.notaMin) return "nota baixa";
  if (c.precoMin != null && (p.preco ?? 0) < c.precoMin) return "preço abaixo do mínimo";
  if (c.precoMax != null && c.precoMax > 0 && (p.preco ?? Infinity) > c.precoMax) return "preço acima do máximo";
  return null;
}

/** Quanto o produto pode render: ganho por venda × vendas recentes. É a ordem do garimpo. */
export function potencial(p: ProdutoDaApi): number {
  return duasCasas((p.comissao_valor ?? 0) * (p.vendas_api ?? 0));
}

/** Junta as páginas de uma palavra (o mesmo item aparece em várias), filtra e fica com os melhores. */
export function escolher(ofertas: Oferta[], c: ConfigGarimpo) {
  const porItem = new Map<string, ProdutoDaApi>();
  for (const o of ofertas) {
    if (!o?.itemId || !o.productName) continue;
    porItem.set(String(o.itemId), ofertaParaProduto(o));
  }
  const motivos: Record<string, number> = {};
  const aprovados: ProdutoDaApi[] = [];
  for (const p of porItem.values()) {
    const m = motivoFora(p, c);
    if (m) motivos[m] = (motivos[m] ?? 0) + 1;
    else aprovados.push(p);
  }
  aprovados.sort((a, b) => potencial(b) - potencial(a));
  return { escolhidos: aprovados.slice(0, c.porPalavra), vistos: porItem.size, motivos };
}

/**
 * Nicho pelo nome do produto contando as palavras de cada nicho (a regra comum pega a primeira que achar,
 * e "Saia midi com elástico" cairia em Fitness). Empate: vale o nicho da palavra buscada.
 */
export function nichoDe(palavra: string, titulo: string) {
  const texto = ` ${titulo} `.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const daPalavra = classificarNicho(palavra);
  let melhor = { nicho: OUTROS, pontos: 0 };
  for (const [nicho, palavras] of Object.entries(NICHOS)) {
    const pontos = palavras.filter((p) => new RegExp(`\\b${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(s|es)?\\b`).test(texto)).length;
    if (pontos > melhor.pontos || (pontos === melhor.pontos && pontos > 0 && nicho === daPalavra)) melhor = { nicho, pontos };
  }
  return melhor.pontos ? melhor.nicho : daPalavra;
}
