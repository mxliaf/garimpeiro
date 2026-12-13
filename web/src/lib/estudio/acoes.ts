"use server";

import { z } from "zod";
import { gerarPacote } from "@/lib/estudio/gerar";
import { LISTA_TIPOS, type DadosProduto, type ResultadoEstudio } from "@/lib/estudio/instrucoes";
import { supabaseServidor } from "@/lib/supabase/server";

export type Conteudo = {
  id: string;
  tipo_video: string;
  modelo: string | null;
  criado_em: string;
  resultado: ResultadoEstudio & { avisos?: string[]; usou_foto?: boolean };
};

export type RespostaGerar = { ok: true; conteudo: Conteudo } | { ok: false; erro: string };

const Pedido = z.object({
  produtoId: z.uuid().optional(),
  viralSlug: z.string().regex(/^[a-z0-9-]{1,120}$/).optional(),
  tipo: z.enum(LISTA_TIPOS as [string, ...string[]]),
  modo: z.enum(["caprichado", "rapido"]),
  observacao: z.string().trim().max(500).optional(),
});

export async function gerarConteudo(entrada: z.input<typeof Pedido>): Promise<RespostaGerar> {
  const lido = Pedido.safeParse(entrada);
  if (!lido.success) return { ok: false, erro: "Pedido inválido." };
  const { produtoId, viralSlug, tipo, modo, observacao } = lido.data;
  if (!produtoId === !viralSlug) return { ok: false, erro: "Pedido inválido." };

  const supabase = await supabaseServidor();
  const { data: sessao } = await supabase.auth.getClaims();
  if (!sessao?.claims) return { ok: false, erro: "Sua sessão expirou. Entre de novo." };

  let produto: (DadosProduto & { imagem_url?: string | null }) | null = null;
  if (produtoId) {
    const { data } = await supabase
      .from("produtos")
      .select("titulo, descricao, loja, nicho, vendas, avaliacao, fonte, imagem_url")
      .eq("id", produtoId)
      .maybeSingle();
    produto = data;
  } else {
    // viral da gringa: a capa do vídeo mais visto mostra o produto em uso
    const { data } = await supabase
      .from("virais_ranking")
      .select("nome, nome_en, descricao, nicho, capa")
      .eq("slug", viralSlug!)
      .maybeSingle();
    if (data) {
      produto = {
        titulo: data.nome_en ? `${data.nome} (${data.nome_en})` : data.nome,
        descricao: [data.descricao, "Produto viral em vídeos dos EUA/gringa; a imagem é a capa de um desses vídeos (o produto aparece em uso)."]
          .filter(Boolean)
          .join(" "),
        nicho: data.nicho,
        imagem_url: data.capa,
      };
    }
  }
  if (!produto) return { ok: false, erro: "Produto não encontrado." };

  let pacote;
  try {
    pacote = await gerarPacote({
      produto,
      imagemUrl: produto.imagem_url,
      tipo: tipo as (typeof LISTA_TIPOS)[number],
      modo,
      observacao: observacao || undefined,
    });
  } catch (erro) {
    const msg = erro instanceof Error ? erro.message : String(erro);
    console.error("estudio: falha ao gerar", msg);
    if (/abort|timeout/i.test(msg)) return { ok: false, erro: "A IA demorou demais. Tente de novo ou use o modo Rápido." };
    if (/429|quota|exhausted/i.test(msg)) return { ok: false, erro: "Chegou no limite grátis do Gemini por agora. Espere um minuto e tente de novo." };
    if (/503|unavailable|high demand|overloaded/i.test(msg)) return { ok: false, erro: "O Gemini está lotado agora. Tente de novo em alguns minutos." };
    return { ok: false, erro: "A IA não conseguiu gerar agora. Tente de novo." };
  }

  const { data: salvo, error } = await supabase
    .from("conteudos")
    .insert({
      produto_id: produtoId ?? null,
      viral_slug: viralSlug ?? null,
      tipo_video: tipo,
      modelo: pacote.modelo,
      resultado: { ...pacote.resultado, avisos: pacote.avisos, usou_foto: pacote.usouFoto },
    })
    .select("id, tipo_video, modelo, criado_em, resultado")
    .single();
  if (error || !salvo) {
    console.error("estudio: erro ao salvar", error?.message);
    return { ok: false, erro: "Gerou, mas não consegui salvar. Tente de novo." };
  }
  return { ok: true, conteudo: salvo as Conteudo };
}
