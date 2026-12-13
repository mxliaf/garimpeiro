import { timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { z } from "zod";
import { garantirFicha } from "@/lib/estudio/ficha";
import { guardarFotosDaLoja } from "@/lib/fotos-loja";
import { estruturarProduto } from "@/lib/gemini";
import { classificarNicho } from "@/lib/nichos";
import { CAMPOS_DA_IA, Produto } from "@/lib/produto";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * Recebe um produto capturado pela extensão do Chrome.
 * Autenticação: cabeçalho  Authorization: Bearer <CAPTURE_SECRET_TOKEN>
 *
 * Se a extensão não achar o nome do produto na página, ela manda só o texto
 * (texto_capturado) e o Gemini preenche os campos que faltarem.
 */

// A extensão chama de outra origem (chrome-extension://). Sem cookies: a proteção é o token.
// baixar as fotos e ler com a IA pode levar alguns segundos
export const maxDuration = 60;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Max-Age": "86400",
};

function responder(corpo: unknown, status: number) {
  return Response.json(corpo, { status, headers: CORS });
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

function tokenValido(cabecalho: string | null): boolean {
  const esperado = process.env.CAPTURE_SECRET_TOKEN;
  if (!esperado || esperado.length < 32 || !cabecalho?.startsWith("Bearer ")) return false;
  const recebido = Buffer.from(cabecalho.slice(7));
  const certo = Buffer.from(esperado);
  return recebido.length === certo.length && timingSafeEqual(recebido, certo);
}

export async function POST(request: Request) {
  if (!tokenValido(request.headers.get("authorization"))) {
    return responder({ ok: false, erro: "Token inválido." }, 401);
  }

  let corpo: unknown;
  try {
    corpo = await request.json();
  } catch {
    return responder({ ok: false, erro: "Corpo não é JSON." }, 400);
  }

  const lido = Produto.safeParse(corpo);
  if (!lido.success) {
    return responder({ ok: false, erro: "Dados inválidos.", detalhes: z.treeifyError(lido.error) }, 422);
  }

  let p = lido.data;
  let usouIa = false;
  if (!p.titulo && p.texto_capturado) {
    const extraido = await estruturarProduto(p.texto_capturado, p.fonte, p.link_produto);
    if (extraido) {
      // a IA só preenche o que a extensão não achou; depois passa pela mesma validação
      const completo: Record<string, unknown> = { ...p };
      for (const campo of CAMPOS_DA_IA) {
        if (completo[campo] === undefined && extraido[campo] !== undefined && extraido[campo] !== null) {
          completo[campo] = extraido[campo];
        }
      }
      const revalidado = Produto.safeParse(completo);
      if (revalidado.success) {
        p = revalidado.data;
        usouIa = true;
      }
    }
  }
  if (!p.titulo) {
    return responder({ ok: false, erro: "Não achei o nome do produto nesta página. Abra a página do produto e tente de novo." }, 422);
  }

  // o que não é coluna da tabela vai para dados_brutos (fotos são guardadas à parte, logo abaixo)
  const { fotos: fotosDaLoja, legendas_fotos, variacoes, especificacoes, ...campos } = p;
  const linha: Record<string, unknown> & { titulo: string; dados_brutos: Record<string, unknown> } = {
    ...campos,
    titulo: p.titulo,
    nicho: classificarNicho(p.nicho, p.titulo),
    vendas: p.vendas === undefined ? undefined : Math.round(p.vendas),
    dados_brutos: {
      ...(p.dados_brutos ?? {}),
      ...(usouIa ? { estruturado_por_ia: true } : {}),
      ...(variacoes?.length ? { variacoes } : {}),
      ...(especificacoes?.length ? { especificacoes } : {}),
    },
  };

  const banco = supabaseAdmin();
  type Existente = { id: string; titulo: string; descricao: string | null; imagem_url: string | null; dados_brutos: Record<string, unknown> | null };
  let existente: Existente | null = null;
  if (p.origem_id) {
    const { data: achado } = await banco
      .from("produtos")
      .select("id, titulo, descricao, imagem_url, dados_brutos")
      .eq("fonte", p.fonte)
      .eq("origem_id", p.origem_id)
      .maybeSingle();
    existente = achado as Existente | null;
  }

  let id: string;
  if (existente) {
    // já estava no app (ex.: veio da planilha): completa sem apagar o que você já tinha
    const { titulo: _titulo, ...resto } = linha;
    void _titulo;
    const atualizar: Record<string, unknown> = {
      ...resto,
      dados_brutos: { ...(existente.dados_brutos ?? {}), ...linha.dados_brutos },
      atualizado_em: new Date().toISOString(),
    };
    // a capa que você escolheu e uma descrição mais completa ficam
    if (existente.imagem_url?.includes("/storage/v1/object/public/")) delete atualizar.imagem_url;
    if ((existente.descricao?.length ?? 0) > (p.descricao?.length ?? 0)) delete atualizar.descricao;
    const { error } = await banco.from("produtos").update(atualizar).eq("id", existente.id);
    if (error) {
      console.error("capture: erro ao atualizar", error.message);
      return responder({ ok: false, erro: "Não consegui gravar no banco." }, 500);
    }
    id = existente.id;
  } else {
    const { data, error } = await banco.from("produtos").insert(linha).select("id").single();
    if (error || !data) {
      console.error("capture: erro ao gravar", error?.message);
      return responder({ ok: false, erro: "Não consegui gravar no banco." }, 500);
    }
    id = data.id;
  }

  // fotos do anúncio → espaço "fotos" do app; depois a IA lê as fotos (sem segurar a resposta)
  let fotos = { novas: 0, total: 0 };
  if (fotosDaLoja?.length) {
    try {
      fotos = await guardarFotosDaLoja(banco, id, fotosDaLoja, legendas_fotos);
    } catch (erro) {
      console.error("capture: erro ao guardar fotos", erro instanceof Error ? erro.message : erro);
    }
    if (fotos.novas) after(() => garantirFicha(banco, id).catch(() => null));
  }

  return responder(
    {
      ok: true,
      id,
      titulo: existente?.titulo ?? linha.titulo,
      ia: usouIa,
      atualizado: Boolean(existente),
      fotos: fotos.total,
      fotos_novas: fotos.novas,
      detalhes: Boolean(especificacoes?.length),
      variacoes: variacoes?.length ?? 0,
      url: `/produtos/${id}`,
    },
    existente ? 200 : 201,
  );
}
