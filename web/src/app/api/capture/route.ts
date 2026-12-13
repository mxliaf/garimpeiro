import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { estruturarProduto } from "@/lib/gemini";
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

const numero = z.preprocess((v) => {
  if (v === null || v === undefined || v === "") return undefined;
  if (typeof v === "number") return v;
  // aceita "R$ 1.234,56", "12,5%", "3,3 mil"
  const texto = String(v).toLowerCase().replace(/r\$|%|\s/g, "");
  const mil = texto.endsWith("mil") ? 1000 : 1;
  const limpo = texto.replace(/mil$/, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
  const n = Number(limpo);
  return Number.isFinite(n) ? n * mil : undefined;
}, z.number().nonnegative().optional());

const url = z.url({ protocol: /^https?$/ }).max(2000).optional().or(z.literal("").transform(() => undefined));

const Produto = z.object({
  fonte: z.enum(["shopee", "tiktok", "manual"]),
  origem_id: z.string().trim().max(100).optional(),
  loja_id: z.string().trim().max(100).optional(),
  titulo: z.string().trim().min(1).max(500).optional(),
  descricao: z.string().trim().max(10_000).optional(),
  preco: numero,
  preco_original: numero,
  comissao_pct: numero,
  comissao_valor: numero,
  vendas: numero,
  avaliacao: numero,
  loja: z.string().trim().max(200).optional(),
  nicho: z.string().trim().max(60).optional(),
  imagem_url: url,
  link_produto: url,
  link_afiliado: url,
  texto_capturado: z.string().max(20_000).optional(),
  dados_brutos: z.record(z.string(), z.unknown()).optional(),
}).refine((p) => p.titulo || (p.texto_capturado && p.texto_capturado.trim().length >= 20), {
  message: "Mande o título do produto ou o texto da página (texto_capturado).",
  path: ["titulo"],
});

const CAMPOS_DA_IA = [
  "titulo", "preco", "preco_original", "comissao_pct", "comissao_valor",
  "vendas", "avaliacao", "loja", "nicho", "descricao",
] as const;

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
    vendas: p.vendas === undefined ? undefined : Math.round(p.vendas),
    dados_brutos: { ...(p.dados_brutos ?? {}), ...(usouIa ? { estruturado_por_ia: true } : {}) },
  };

  const banco = supabaseAdmin();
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
