import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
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

  const linha = {
    ...p,
    titulo: p.titulo,
    nicho: classificarNicho(p.nicho, p.titulo),
    vendas: p.vendas === undefined ? undefined : Math.round(p.vendas),
    dados_brutos: { ...(p.dados_brutos ?? {}), ...(usouIa ? { estruturado_por_ia: true } : {}) },
  };

  const banco = supabaseAdmin();
  if (p.origem_id) {
    // produto que já veio de uma planilha: não perder a ideia de vídeo e o link da oferta
    const { data: atual } = await banco
      .from("produtos")
      .select("dados_brutos")
      .eq("fonte", p.fonte)
      .eq("origem_id", p.origem_id)
      .maybeSingle();
    if (atual?.dados_brutos) linha.dados_brutos = { ...atual.dados_brutos, ...linha.dados_brutos };
  }
  const consulta = p.origem_id
    ? banco.from("produtos").upsert(linha, { onConflict: "fonte,origem_id" })
    : banco.from("produtos").insert(linha);
  const { data, error } = await consulta.select("id").single();

  if (error) {
    console.error("capture: erro ao gravar", error.message);
    return responder({ ok: false, erro: "Não consegui gravar no banco." }, 500);
  }
  return responder({ ok: true, id: data.id, titulo: linha.titulo, ia: usouIa, url: `/produtos/${data.id}` }, 201);
}
