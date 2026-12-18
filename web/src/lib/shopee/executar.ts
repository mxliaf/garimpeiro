import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { buscarOfertas, type OrdemApi } from "./api";
import { CONFIG_PADRAO, ConfigGarimpo, escolher, nichoDe, potencial, type Oferta, type ProdutoDaApi } from "./garimpo";

/**
 * Garimpo automático: busca cada palavra na API de Afiliados, filtra, e grava os melhores
 * na lista de Produtos (sem duplicar: o mesmo item é atualizado).
 * As escolhas da tela Garimpo e o resumo da última rodada ficam num arquivo privado do Supabase.
 */

const PASTA = "garimpeiro";
const ARQUIVO = "garimpo/config.json";

export type Resumo = {
  quando: string;
  origem: "botao" | "diario";
  novos: number;
  atualizados: number;
  vistos: number;
  ignorados: Record<string, number>;
  erros: string[];
  /** Produtos gravados nesta rodada, do maior potencial para o menor. */
  ids: string[];
  segundos: number;
};

export type Guardado = { config: ConfigGarimpo; ultima?: Resumo };

export async function lerGuardado(banco: SupabaseClient): Promise<Guardado> {
  const { data } = await banco.storage.from(PASTA).download(ARQUIVO);
  if (!data) return { config: CONFIG_PADRAO };
  try {
    const json = JSON.parse(await data.text()) as { config?: unknown; ultima?: Resumo };
    const config = ConfigGarimpo.safeParse(json.config);
    return { config: config.success ? config.data : CONFIG_PADRAO, ultima: json.ultima };
  } catch {
    return { config: CONFIG_PADRAO };
  }
}

export async function guardar(banco: SupabaseClient, g: Guardado) {
  const { data: pasta } = await banco.storage.getBucket(PASTA);
  if (!pasta) await banco.storage.createBucket(PASTA, { public: false });
  const { error } = await banco.storage
    .from(PASTA)
    .upload(ARQUIVO, new Blob([JSON.stringify(g)], { type: "application/json" }), { upsert: true, contentType: "application/json" });
  if (error) throw new Error(`não consegui guardar as escolhas do garimpo: ${error.message}`);
}

/** Roda as tarefas com no máximo `n` ao mesmo tempo (a API da Shopee falha mais com muitas juntas). */
async function emFila<T>(tarefas: (() => Promise<T>)[], n: number): Promise<T[]> {
  const saida: T[] = new Array(tarefas.length);
  let proxima = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, tarefas.length) }, async () => {
      while (proxima < tarefas.length) {
        const i = proxima++;
        saida[i] = await tarefas[i]();
      }
    }),
  );
  return saida;
}

/**
 * Para cada palavra: as páginas 1 a 6 dos mais vendidos (300 produtos).
 * As primeiras trazem os campeões (milhares de vendas, centenas de afiliados): o teto de vendas tira esses,
 * e o que sobra é a faixa do meio, que vende bem mas ainda tem pouca gente divulgando.
 * "Maiores comissões" ficou de fora: quase tudo ali tem 0 venda e muito afiliado atrás da comissão.
 */
const BUSCAS: [OrdemApi, number][] = [1, 2, 3, 4, 5, 6].map((pagina) => [2, pagina]);

type Existente = {
  id: string;
  fonte: string;
  origem_id: string;
  vendas: number | null;
  loja: string | null;
  imagem_url: string | null;
  link_produto: string | null;
  link_afiliado: string | null;
  dados_brutos: Record<string, unknown> | null;
};

const CAMPOS_EXISTENTE = "id, fonte, origem_id, vendas, loja, imagem_url, link_produto, link_afiliado, dados_brutos";
const FONTES_SHOPEE = ["shopee", "shopee_api"];

/** O que a API sabe além das colunas, guardado em dados_brutos. */
export const extrasDaApi = (p: ProdutoDaApi, agora = new Date().toISOString()) => ({
  vendas_api: p.vendas_api,
  potencial: potencial(p),
  comissao_loja_pct: p.comissao_loja_pct,
  api_atualizado_em: agora,
});

/** O produto da Shopee que já está na lista (mesmo item), se houver. */
export async function acharExistente(banco: SupabaseClient, origemId: string) {
  const { data, error } = await banco.from("produtos").select(CAMPOS_EXISTENTE).in("fonte", FONTES_SHOPEE).eq("origem_id", origemId).limit(1);
  if (error) throw new Error(error.message);
  return (data?.[0] as Existente | undefined) ?? undefined;
}

/**
 * Grava um produto vindo da API: atualiza o mesmo item se ele já existe, senão cria.
 * Preço e comissão valem os da API (são os de agora); o resto só completa o que falta.
 */
export async function gravarDaApi(
  banco: SupabaseClient,
  p: ProdutoDaApi,
  e: Existente | undefined,
  { nicho, extras, origem }: { nicho: string; extras: Record<string, unknown>; origem: string },
): Promise<{ id: string; novo: boolean } | { erro: string }> {
  const agora = new Date().toISOString();
  if (e) {
    const { error } = await banco
      .from("produtos")
      .update({
        loja_id: p.loja_id,
        preco: p.preco,
        preco_original: p.preco_original,
        comissao_pct: p.comissao_pct,
        comissao_valor: p.comissao_valor,
        ...(p.avaliacao != null ? { avaliacao: p.avaliacao } : {}),
        ...(e.vendas == null && p.vendas_api != null ? { vendas: p.vendas_api } : {}),
        ...(!e.loja && p.loja ? { loja: p.loja } : {}),
        ...(!e.imagem_url && p.imagem_url ? { imagem_url: p.imagem_url } : {}),
        ...(!e.link_produto ? { link_produto: p.link_produto } : {}),
        ...(!e.link_afiliado && p.link_afiliado ? { link_afiliado: p.link_afiliado } : {}),
        dados_brutos: { ...(e.dados_brutos ?? {}), ...extras },
        atualizado_em: agora,
      })
      .eq("id", e.id);
    return error ? { erro: error.message } : { id: e.id, novo: false };
  }
  const { data, error } = await banco
    .from("produtos")
    .insert({
      fonte: "shopee",
      origem_id: p.origem_id,
      loja_id: p.loja_id,
      titulo: p.titulo,
      preco: p.preco,
      preco_original: p.preco_original,
      comissao_pct: p.comissao_pct,
      comissao_valor: p.comissao_valor,
      vendas: p.vendas_api,
      avaliacao: p.avaliacao,
      loja: p.loja,
      nicho,
      imagem_url: p.imagem_url,
      link_produto: p.link_produto,
      link_afiliado: p.link_afiliado,
      dados_brutos: { origem, vendas_fonte: "api", ...extras },
    })
    .select("id")
    .single();
  return error || !data ? { erro: error?.message ?? "sem id" } : { id: data.id as string, novo: true };
}

export async function executarGarimpo(banco: SupabaseClient, config: ConfigGarimpo, origem: Resumo["origem"]): Promise<Resumo> {
  const inicio = Date.now();
  const erros: string[] = [];
  const ignorados: Record<string, number> = {};
  let vistos = 0;

  // 1. buscar
  const tarefas = config.palavras.flatMap((palavra) =>
    BUSCAS.map(([ordem, pagina]) => async () => {
      try {
        return { palavra, ofertas: (await buscarOfertas(palavra, ordem, pagina)).ofertas };
      } catch (e) {
        erros.push(`"${palavra}": ${e instanceof Error ? e.message : e}`);
        return { palavra, ofertas: [] as Oferta[] };
      }
    }),
  );
  const resultados = await emFila(tarefas, 4);

  // 2. filtrar e escolher os melhores de cada palavra
  const escolhidos = new Map<string, ProdutoDaApi & { palavra: string }>();
  for (const palavra of config.palavras) {
    const ofertas = resultados.filter((r) => r.palavra === palavra).flatMap((r) => r.ofertas);
    const r = escolher(ofertas, config);
    vistos += r.vistos;
    for (const [m, n] of Object.entries(r.motivos)) ignorados[m] = (ignorados[m] ?? 0) + n;
    for (const p of r.escolhidos) if (!escolhidos.has(p.origem_id)) escolhidos.set(p.origem_id, { ...p, palavra });
  }
  const lista = [...escolhidos.values()].sort((a, b) => potencial(b) - potencial(a));

  // 3. gravar (o mesmo item da Shopee é atualizado, nunca duplicado)
  let novos = 0;
  let atualizados = 0;
  const ids: string[] = [];
  if (lista.length) {
    const { data, error } = await banco
      .from("produtos")
      .select(CAMPOS_EXISTENTE)
      .in("fonte", FONTES_SHOPEE)
      .in(
        "origem_id",
        lista.map((p) => p.origem_id),
      );
    if (error) {
      erros.push(`banco: ${error.message}`);
    } else {
      const existentes = new Map((data as Existente[]).map((e) => [e.origem_id, e]));
      const agora = new Date().toISOString();
      const extras = (p: ProdutoDaApi) => extrasDaApi(p, agora);

      for (const p of lista) {
        const r = await gravarDaApi(banco, p, existentes.get(p.origem_id), {
          nicho: nichoDe(p.palavra, p.titulo),
          extras: { ...extras(p), palavra_garimpo: p.palavra },
          origem: "api",
        });
        if ("erro" in r) erros.push(`gravar ${p.origem_id}: ${r.erro}`);
        else {
          if (r.novo) novos++;
          else atualizados++;
          ids.push(r.id);
        }
      }
    }
  }

  return {
    quando: new Date().toISOString(),
    origem,
    novos,
    atualizados,
    vistos,
    ignorados,
    erros: erros.slice(0, 10),
    ids,
    segundos: Math.round((Date.now() - inicio) / 1000),
  };
}
