import "server-only";
import { ThinkingLevel, type Part } from "@google/genai";
import { gemini, MODELO_GEMINI, MODELO_RAPIDO } from "@/lib/gemini";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Fotos do produto e "ficha visual": o que a IA vê nas fotos reais do anúncio
 * (cores, material, formato, peças e contagens, detalhes). A ficha entra no pedido
 * do Estúdio para os prompts descreverem o produto como ele é, e a usuária pode corrigir.
 */

export type FichaVisual = {
  texto: string;
  frase_en: string;
  /** fotos que a IA leu (se mudarem, a ficha é lida de novo) */
  fotos: string[];
  editada?: boolean;
  gerada_em: string;
};

export const MAX_FOTOS = 10;
/** quantas fotos vão para o Gemini em cada pedido */
const FOTOS_NO_PEDIDO = 6;
const LIMITE_FOTO = 5 * 1024 * 1024;

type Supabase = SupabaseClient;
type Brutos = Record<string, unknown>;

/** Capa primeiro, depois as fotos enviadas, sem repetir. */
export function fotosDoProduto(imagemUrl: string | null | undefined, brutos: unknown): string[] {
  const enviadas = Array.isArray((brutos as Brutos | null)?.fotos) ? ((brutos as Brutos).fotos as unknown[]) : [];
  const lista = [imagemUrl, ...enviadas].filter((u): u is string => typeof u === "string" && u.startsWith("https://"));
  return [...new Set(lista)];
}

export function fichaDe(brutos: unknown): FichaVisual | null {
  const f = (brutos as Brutos | null)?.ficha_visual as FichaVisual | undefined;
  return f && typeof f.texto === "string" && f.texto.trim() ? f : null;
}

export const mesmasFotos = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** De que é cada foto (ex.: "Cor: Dourado"), quando a extensão soube dizer. */
export function legendasDe(brutos: unknown): Record<string, string> {
  const l = (brutos as Brutos | null)?.legendas_fotos;
  return l && typeof l === "object" ? (l as Record<string, string>) : {};
}

type Variacao = { grupo: string; opcoes: { nome: string }[] };
type Especificacao = { nome: string; valor: string };

/** Especificações e variações que a extensão trouxe do anúncio, em texto para a IA. */
export function detalhesDoProduto(brutos: unknown): string | undefined {
  const b = (brutos as Brutos | null) ?? {};
  const linhas: string[] = [];
  const espec = Array.isArray(b.especificacoes) ? (b.especificacoes as Especificacao[]) : [];
  if (espec.length) linhas.push(`Especificações: ${espec.map((e) => `${e.nome}: ${e.valor}`).join("; ")}`);
  const vars = Array.isArray(b.variacoes) ? (b.variacoes as Variacao[]) : [];
  for (const v of vars) linhas.push(`Variações de ${v.grupo}: ${v.opcoes.map((o) => o.nome).join(", ")}`);
  return linhas.length ? linhas.join("\n").slice(0, 3000) : undefined;
}

/**
 * Baixa as fotos para mandar ao Gemini, cada uma com a legenda dela (Foto 2 — Cor: Dourado).
 * As que falharem ficam de fora.
 */
export async function baixarFotos(urls: string[], max = FOTOS_NO_PEDIDO, legendas: Record<string, string> = {}): Promise<Part[]> {
  const partes = await Promise.all(
    urls.slice(0, max).map(async (url): Promise<Part | null> => {
      if (!url.startsWith("https://")) return null;
      try {
        const r = await fetch(url, { signal: AbortSignal.timeout(8000), redirect: "follow" });
        const tipo = r.headers.get("content-type")?.split(";")[0].trim() ?? "";
        if (!r.ok || !/^image\/(jpeg|png|webp)$/.test(tipo)) return null;
        const bytes = Buffer.from(await r.arrayBuffer());
        if (bytes.length === 0 || bytes.length > LIMITE_FOTO) return null;
        return { inlineData: { mimeType: tipo, data: bytes.toString("base64") } };
      } catch {
        return null;
      }
    }),
  );
  const saida: Part[] = [];
  partes.forEach((p, i) => {
    if (!p) return;
    const legenda = legendas[urls[i]];
    saida.push({ text: `Foto ${i + 1}${i === 0 ? " (principal)" : ""}${legenda ? ` — ${legenda}` : ""}:` }, p);
  });
  return saida;
}

/** Quantas fotos de verdade há nas partes (as legendas são texto). */
export const contarFotos = (partes: Part[]) => partes.filter((p) => p.inlineData).length;

const ESQUEMA_FICHA = {
  type: "object",
  properties: {
    texto: {
      type: "string",
      description:
        "EM PORTUGUÊS, em tópicos curtos começando com '- ': o que é o produto; cores exatas da versão principal (tom, e o que ela NÃO é); material e textura que dá para ver; formato e proporções; partes e contagens exatas (números em MAIÚSCULAS, ex.: EXATAMENTE 2 alças); detalhes marcantes (fivelas, costuras, botões, pedras, estampas, brilho, recortes); textos e logos impressos; outras cores ou variações que aparecem nas fotos; medidas só se aparecerem escritas nas fotos.",
    },
    frase_en: {
      type: "string",
      description:
        "EM INGLÊS, uma frase densa de 200 a 350 caracteres que descreve a versão principal do produto para um gerador de vídeo: o que é, cor exata com o que ela não é, material, formato, contagens em MAIÚSCULAS e os 2 ou 3 detalhes que não podem mudar. Descreva SÓ o produto parado: sem mãos, sem ação, sem cenário e sem o que está dentro dele nas fotos (nada de 'held', 'with grapes', 'on a table').",
    },
  },
  required: ["texto", "frase_en"],
  propertyOrdering: ["texto", "frase_en"],
};

const PEDIDO_FICHA = (titulo: string, descricao?: string | null, n = 1, detalhes?: string) =>
  [
    `Estas ${n} fotos são do anúncio real deste produto: "${titulo}".`,
    descricao ? `Texto do anúncio (pode ajudar com material e medidas): ${descricao.slice(0, 2000)}` : "",
    detalhes ? `Detalhes do anúncio:\n${detalhes}` : "",
    "Fotos com legenda de variação (ex.: Cor: Dourado) mostram aquela opção: use-as para listar as variações, não para a cor principal.",
    "",
    "Descreva o produto EXATAMENTE como aparece nas fotos, para um gerador de vídeo por IA reproduzir sem mudar nada.",
    "- A PRIMEIRA foto é a principal: descreva a cor e a versão dela. Outras cores ou modelos que aparecerem, liste à parte como variações.",
    "- Algumas fotos podem ser tabela de medidas, montagem ou o produto em uso: use só o que ajuda a descrever o produto.",
    "- Não invente: se não dá para ver, não escreva. Não elogie, só descreva.",
  ]
    .filter(Boolean)
    .join("\n");

async function chamarFicha(modelo: string, partes: Part[]) {
  const resposta = await gemini().models.generateContent({
    model: modelo,
    contents: [{ role: "user", parts: partes }],
    config: {
      responseMimeType: "application/json",
      responseJsonSchema: ESQUEMA_FICHA,
      temperature: 0.2,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      abortSignal: AbortSignal.timeout(90_000),
    },
  });
  const r = JSON.parse(resposta.text ?? "") as { texto?: string; frase_en?: string };
  if (!r.texto?.trim() || !r.frase_en?.trim()) throw new Error("Ficha veio vazia.");
  return { texto: r.texto.trim().slice(0, 4000), frase_en: r.frase_en.trim().slice(0, 600) };
}

/** Lê as fotos com o Gemini e devolve a ficha visual (sem gravar). */
export async function lerFicha(
  fotos: string[],
  titulo: string,
  descricao?: string | null,
  extras: { legendas?: Record<string, string>; detalhes?: string } = {},
) {
  const imagens = await baixarFotos(fotos, FOTOS_NO_PEDIDO + 2, extras.legendas);
  const n = contarFotos(imagens);
  if (!n) return null;
  const partes: Part[] = [...imagens, { text: PEDIDO_FICHA(titulo, descricao, n, extras.detalhes) }];
  try {
    return await chamarFicha(MODELO_GEMINI, partes);
  } catch {
    // o modelo maior às vezes fica lotado no plano grátis
    return await chamarFicha(MODELO_RAPIDO, partes);
  }
}

/**
 * Garante a ficha visual do produto: lê as fotos se ainda não leu, se as fotos mudaram
 * (e a usuária não corrigiu a ficha à mão) ou se `forcar`. Grava no produto.
 */
export async function garantirFicha(supabase: Supabase, produtoId: string, forcar = false): Promise<FichaVisual | null> {
  const { data: p } = await supabase
    .from("produtos")
    .select("titulo, descricao, imagem_url, dados_brutos")
    .eq("id", produtoId)
    .maybeSingle();
  if (!p) return null;
  const fotos = fotosDoProduto(p.imagem_url, p.dados_brutos);
  const atual = fichaDe(p.dados_brutos);
  if (!fotos.length) return atual;
  if (!forcar && atual && (atual.editada || mesmasFotos(atual.fotos ?? [], fotos))) return atual;

  const lida = await lerFicha(fotos, p.titulo, p.descricao, {
    legendas: legendasDe(p.dados_brutos),
    detalhes: detalhesDoProduto(p.dados_brutos),
  });
  if (!lida) return atual;
  const ficha: FichaVisual = { ...lida, fotos, gerada_em: new Date().toISOString() };
  await supabase
    .from("produtos")
    .update({ dados_brutos: { ...((p.dados_brutos as Brutos) ?? {}), ficha_visual: ficha } })
    .eq("id", produtoId);
  return ficha;
}
