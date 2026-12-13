"use server";

import { z } from "zod";
import { detalhesDoProduto, fotosDoProduto, garantirFicha, legendasDe } from "@/lib/estudio/ficha";
import { gerarPacote, type Modo } from "@/lib/estudio/gerar";
import { sugerirOpcoes, type SugestaoEstudio } from "@/lib/estudio/sugerir";
import {
  DESTINOS,
  LISTA_DESTINOS,
  LISTA_ESTILOS,
  LISTA_TIPOS,
  type DadosProduto,
  type Destino,
  type EstiloVisual,
  type ResultadoEstudio,
  type TipoVideo,
} from "@/lib/estudio/instrucoes";
import { supabaseServidor } from "@/lib/supabase/server";

type Extras = {
  avisos?: string[];
  usou_foto?: boolean;
  fotos_usadas?: number;
  usou_ficha?: boolean;
  estilo?: EstiloVisual;
  destino?: Destino;
  versao?: number;
  refinado_de?: string;
  pedido_ajuste?: string;
  referencias?: number;
};

/** Pacotes antigos (antes do storyboard) tinham 3 prompts e 3 roteiros. */
export type ResultadoAntigo = {
  prompts_video: { titulo: string; duracao: string; primeiro_segundo: string; prompt: string; conferir: string[] }[];
  roteiros?: unknown[];
  legenda: string;
  hashtags: ResultadoEstudio["hashtags"];
};

export type Conteudo = {
  id: string;
  tipo_video: string;
  modelo: string | null;
  criado_em: string;
  resultado: (ResultadoEstudio | ResultadoAntigo) & Extras;
};

export type RespostaGerar = { ok: true; conteudo: Conteudo } | { ok: false; erro: string };

type Supabase = Awaited<ReturnType<typeof supabaseServidor>>;
type Alvo = { produtoId?: string; viralSlug?: string };

async function carregarProduto(supabase: Supabase, { produtoId, viralSlug }: Alvo) {
  if (produtoId) {
    const { data } = await supabase
      .from("produtos")
      .select("titulo, descricao, loja, nicho, vendas, avaliacao, fonte, imagem_url, dados_brutos")
      .eq("id", produtoId)
      .maybeSingle();
    if (!data) return null;
    const { imagem_url, dados_brutos, ...produto } = data;
    return {
      ...(produto as DadosProduto),
      detalhes: detalhesDoProduto(dados_brutos),
      imagem_url,
      fotos: fotosDoProduto(imagem_url, dados_brutos),
      legendas: legendasDe(dados_brutos),
      ideia: typeof (dados_brutos as Record<string, unknown> | null)?.ideia_video === "string"
        ? ((dados_brutos as Record<string, unknown>).ideia_video as string)
        : null,
    };
  }
  // viral da gringa: a capa do vídeo mais visto mostra o produto em uso
  const { data } = await supabase
    .from("virais_ranking")
    .select("nome, nome_en, descricao, nicho, capa")
    .eq("slug", viralSlug!)
    .maybeSingle();
  if (!data) return null;
  return {
    titulo: data.nome_en ? `${data.nome} (${data.nome_en})` : data.nome,
    descricao: [data.descricao, "Produto viral em vídeos dos EUA/gringa; a imagem é a capa de um desses vídeos (o produto aparece em uso)."]
      .filter(Boolean)
      .join(" "),
    nicho: data.nicho,
    imagem_url: data.capa,
    fotos: data.capa ? [data.capa] : [],
    legendas: {} as Record<string, string>,
    ideia: null,
  } as DadosProduto & { imagem_url?: string | null; fotos: string[]; legendas: Record<string, string>; ideia: string | null };
}

function mensagemDeErro(erro: unknown): string {
  const msg = erro instanceof Error ? erro.message : String(erro);
  console.error("estudio: falha ao gerar", msg);
  if (/abort|timeout/i.test(msg)) return "A IA demorou demais. Tente de novo ou use o modo Rápido.";
  if (/429|quota|exhausted/i.test(msg)) return "Chegou no limite grátis do Gemini por agora. Espere um minuto e tente de novo.";
  if (/503|unavailable|high demand|overloaded/i.test(msg)) return "O Gemini está lotado agora. Tente de novo em alguns minutos.";
  return "A IA não conseguiu gerar agora. Tente de novo.";
}

async function exigirSessao() {
  const supabase = await supabaseServidor();
  const { data: sessao } = await supabase.auth.getClaims();
  return sessao?.claims ? supabase : null;
}

const Pedido = z.object({
  produtoId: z.uuid().optional(),
  viralSlug: z.string().regex(/^[a-z0-9-]{1,120}$/).optional(),
  tipo: z.enum(LISTA_TIPOS as [string, ...string[]]),
  estilo: z.enum(LISTA_ESTILOS as [string, ...string[]]),
  destino: z.enum(LISTA_DESTINOS as [string, ...string[]]),
  modo: z.enum(["caprichado", "rapido"]),
  observacao: z.string().trim().max(500).optional(),
});

export async function gerarConteudo(entrada: z.input<typeof Pedido>): Promise<RespostaGerar> {
  const lido = Pedido.safeParse(entrada);
  if (!lido.success) return { ok: false, erro: "Pedido inválido." };
  const { produtoId, viralSlug, tipo, estilo, destino, modo, observacao } = lido.data;
  if (!produtoId === !viralSlug) return { ok: false, erro: "Pedido inválido." };

  const supabase = await exigirSessao();
  if (!supabase) return { ok: false, erro: "Sua sessão expirou. Entre de novo." };
  const produto = await carregarProduto(supabase, { produtoId, viralSlug });
  if (!produto) return { ok: false, erro: "Produto não encontrado." };

  // o que a IA vê nas fotos do anúncio (lê uma vez e guarda; relê quando as fotos mudam)
  const ficha = produtoId ? await garantirFicha(supabase, produtoId).catch(() => null) : null;
  let pacote;
  try {
    pacote = await gerarPacote({
      produto,
      fotos: produto.fotos,
      legendas: produto.legendas,
      ficha,
      tipo: tipo as TipoVideo,
      estilo: estilo as EstiloVisual,
      destino: destino as Destino,
      modo,
      observacao: observacao || undefined,
    });
  } catch (erro) {
    return { ok: false, erro: mensagemDeErro(erro) };
  }
  return salvar(supabase, { produtoId, viralSlug }, tipo, pacote, {
    estilo: estilo as EstiloVisual,
    destino: destino as Destino,
    versao: 1,
    usou_ficha: Boolean(ficha),
  });
}

const PedidoSugestao = z.object({
  produtoId: z.uuid().optional(),
  viralSlug: z.string().regex(/^[a-z0-9-]{1,120}$/).optional(),
});

export type RespostaSugestao = { ok: true; sugestao: SugestaoEstudio } | { ok: false; erro: string };

/** Antes de gerar: a IA lê o produto e sugere tipo, estilo, modo e um pedido extra (fica guardada no produto). */
export async function sugerirParaEstudio(entrada: z.input<typeof PedidoSugestao>): Promise<RespostaSugestao> {
  const lido = PedidoSugestao.safeParse(entrada);
  if (!lido.success || !lido.data.produtoId === !lido.data.viralSlug) return { ok: false, erro: "Pedido inválido." };
  const { produtoId, viralSlug } = lido.data;
  const supabase = await exigirSessao();
  if (!supabase) return { ok: false, erro: "Sua sessão expirou. Entre de novo." };
  const produto = await carregarProduto(supabase, { produtoId, viralSlug });
  if (!produto) return { ok: false, erro: "Produto não encontrado." };

  const ficha = produtoId ? await garantirFicha(supabase, produtoId).catch(() => null) : null;
  let sugestao: SugestaoEstudio;
  try {
    sugestao = await sugerirOpcoes(produto, { ficha: ficha?.texto, ideia: produto.ideia });
  } catch (erro) {
    return { ok: false, erro: mensagemDeErro(erro) };
  }
  if (produtoId) {
    const { data } = await supabase.from("produtos").select("dados_brutos").eq("id", produtoId).maybeSingle();
    await supabase
      .from("produtos")
      .update({ dados_brutos: { ...((data?.dados_brutos as Record<string, unknown>) ?? {}), sugestao_estudio: sugestao } })
      .eq("id", produtoId);
  }
  return { ok: true, sugestao };
}

const IMAGEM_REFERENCIA = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/;

const Ajuste = z.object({
  conteudoId: z.uuid(),
  pedido: z.string().trim().max(1000),
  // até 3 imagens de inspiração, já comprimidas no navegador
  referencias: z.array(z.string().max(1_100_000).regex(IMAGEM_REFERENCIA)).max(3).optional(),
  destino: z.enum(LISTA_DESTINOS as [string, ...string[]]),
  modo: z.enum(["caprichado", "rapido"]),
});

/** Refinar: a usuária diz o que mudar e sai uma nova versão (storyboard e prompts refeitos). */
export async function refinarConteudo(entrada: z.input<typeof Ajuste>): Promise<RespostaGerar> {
  const lido = Ajuste.safeParse(entrada);
  if (!lido.success) return { ok: false, erro: "Escreva o que você quer mudar." };
  const { conteudoId, modo } = lido.data;
  const destino = lido.data.destino as Destino;

  const supabase = await exigirSessao();
  if (!supabase) return { ok: false, erro: "Sua sessão expirou. Entre de novo." };
  const { data: base } = await supabase
    .from("conteudos")
    .select("id, produto_id, viral_slug, tipo_video, resultado")
    .eq("id", conteudoId)
    .maybeSingle();
  if (!base) return { ok: false, erro: "Versão não encontrada." };
  const anterior = base.resultado as ResultadoEstudio & Extras;
  if (!Array.isArray(anterior.storyboard)) return { ok: false, erro: "Esse pacote é do formato antigo. Gere um novo para poder refinar." };

  const alvo = { produtoId: base.produto_id ?? undefined, viralSlug: base.viral_slug ?? undefined };
  const produto = await carregarProduto(supabase, alvo);
  if (!produto) return { ok: false, erro: "Produto não encontrado." };
  const estilo = (LISTA_ESTILOS.includes(anterior.estilo as EstiloVisual) ? anterior.estilo : "ugc_caseiro") as EstiloVisual;
  const destinoAnterior = anterior.destino ?? "youtube_create";
  // só trocar o destino (ex.: levar para o Flow) já é um ajuste válido, mesmo sem texto
  const referencias = (lido.data.referencias ?? []).map((url) => {
    const [, mimeType, data] = url.match(IMAGEM_REFERENCIA)!;
    return { mimeType, data };
  });
  const pedido =
    lido.data.pedido ||
    (referencias.length
      ? "Siga as imagens de referência que anexei (cena, pose, suporte e enquadramento), mantendo o produto igual."
      : "") ||
    (destino !== destinoAnterior
      ? `Mantenha o storyboard e refaça os prompts de vídeo para o ${DESTINOS[destino].nome}, no tamanho e no nível de detalhe desse destino.`
      : "");
  if (pedido.length < 3) return { ok: false, erro: "Escreva o que você quer mudar." };
  const tipo = (LISTA_TIPOS.includes(base.tipo_video as TipoVideo) ? base.tipo_video : "review") as TipoVideo;

  const ficha = alvo.produtoId ? await garantirFicha(supabase, alvo.produtoId).catch(() => null) : null;
  let pacote;
  try {
    pacote = await gerarPacote({ produto, fotos: produto.fotos, legendas: produto.legendas, ficha, tipo, estilo, destino, modo, anterior: { resultado: anterior, pedido }, referencias });
  } catch (erro) {
    return { ok: false, erro: mensagemDeErro(erro) };
  }
  return salvar(supabase, alvo, tipo, pacote, {
    estilo,
    destino,
    versao: (anterior.versao ?? 1) + 1,
    refinado_de: base.id,
    pedido_ajuste: pedido,
    usou_ficha: Boolean(ficha),
    ...(referencias.length ? { referencias: referencias.length } : {}),
  });
}

async function salvar(
  supabase: Supabase,
  { produtoId, viralSlug }: Alvo,
  tipo: string,
  pacote: Awaited<ReturnType<typeof gerarPacote>>,
  extras: Extras,
): Promise<RespostaGerar> {
  const { data: salvo, error } = await supabase
    .from("conteudos")
    .insert({
      produto_id: produtoId ?? null,
      viral_slug: viralSlug ?? null,
      tipo_video: tipo,
      modelo: pacote.modelo,
      resultado: { ...pacote.resultado, ...extras, avisos: pacote.avisos, usou_foto: pacote.usouFoto, fotos_usadas: pacote.fotosUsadas },
    })
    .select("id, tipo_video, modelo, criado_em, resultado")
    .single();
  if (error || !salvo) {
    console.error("estudio: erro ao salvar", error?.message);
    return { ok: false, erro: "Gerou, mas não consegui salvar. Tente de novo." };
  }
  return { ok: true, conteudo: salvo as Conteudo };
}

export type { Modo, SugestaoEstudio };
