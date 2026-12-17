import { z } from "zod";
import { chaveValida } from "@/lib/conector/chave";
import { Aviso, buscarProduto, fotoDoProduto } from "@/lib/conector/produto";

/**
 * Conector do Claude (MCP, "Streamable HTTP" sem sessão): é por aqui que o Garimpeiro reserva busca o produto pelo link.
 * A proteção é a chave no endereço, que só aparece para quem está logada em /conectar-claude. Só leitura.
 */
export const maxDuration = 60;

const VERSOES = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

const Link = z.object({ link: z.string().trim().min(1).max(3000) });
const Foto = z.object({ ref: z.string().max(80), numero: z.number().int().min(1).max(10) });

const FERRAMENTAS = [
  {
    name: "buscar_produto",
    title: "Buscar produto",
    description:
      "Busca um produto pelo link da Shopee (normal ou do Compartilhar) ou do Garimpeiro. Devolve nome, textos do anúncio, quantas fotos há e o ref usado em foto_do_produto. Não grava nada.",
    inputSchema: {
      type: "object",
      properties: { link: { type: "string", description: "Link do produto, ou o ref de uma busca anterior" } },
      required: ["link"],
    },
    annotations: { title: "Buscar produto", readOnlyHint: true, destructiveHint: false },
  },
  {
    name: "foto_do_produto",
    title: "Foto do produto",
    description: "Devolve uma foto do produto (JPG de até 1024 px), pelo ref de buscar_produto e o número da foto.",
    inputSchema: {
      type: "object",
      properties: { ref: { type: "string" }, numero: { type: "integer", minimum: 1 } },
      required: ["ref", "numero"],
    },
    annotations: { title: "Foto do produto", readOnlyHint: true, destructiveHint: false },
  },
];

type Pedido = { id?: string | number; method?: string; params?: Record<string, unknown> };

async function chamar(params: Record<string, unknown> = {}) {
  const falha = (text: string) => ({ isError: true, content: [{ type: "text", text }] });
  try {
    if (params.name === "buscar_produto") {
      const lido = Link.safeParse(params.arguments);
      if (!lido.success) return falha("Cole o link do produto.");
      const produto = await buscarProduto(lido.data.link);
      return { content: [{ type: "text", text: JSON.stringify(produto) }], structuredContent: produto };
    }
    if (params.name === "foto_do_produto") {
      const lido = Foto.safeParse(params.arguments);
      if (!lido.success) return falha("Busque o produto de novo.");
      return { content: [{ type: "image", ...(await fotoDoProduto(lido.data.ref, lido.data.numero)) }] };
    }
  } catch (e) {
    if (e instanceof Aviso) return falha(e.message);
    console.error("conector:", e instanceof Error ? e.message : e);
    return falha("O Garimpeiro não conseguiu buscar agora. Tente de novo em alguns segundos.");
  }
  return null;
}

export async function POST(request: Request, ctx: RouteContext<"/api/mcp/[chave]">) {
  if (!chaveValida((await ctx.params).chave)) return new Response(null, { status: 404 });

  const erro = (id: Pedido["id"] | null, code: number, message: string, status = 200) =>
    Response.json({ jsonrpc: "2.0", id: id ?? null, error: { code, message } }, { status });
  let p: Pedido;
  try {
    p = await request.json();
  } catch {
    return erro(null, -32700, "JSON inválido", 400);
  }
  if (!p || typeof p !== "object" || Array.isArray(p)) return erro(null, -32600, "Pedido inválido", 400);
  // avisos (ex.: notifications/initialized) não têm id e não pedem resposta
  if (p.id === undefined) return new Response(null, { status: 202 });

  const ok = (result: unknown) => Response.json({ jsonrpc: "2.0", id: p.id, result });
  switch (p.method) {
    case "initialize": {
      const pedida = String(p.params?.protocolVersion ?? "");
      return ok({
        protocolVersion: VERSOES.includes(pedida) ? pedida : VERSOES[0],
        capabilities: { tools: {} },
        serverInfo: { name: "garimpeiro", title: "Garimpeiro", version: "1.0.0" },
      });
    }
    case "ping":
      return ok({});
    case "tools/list":
      return ok({ tools: FERRAMENTAS });
    case "tools/call": {
      const r = await chamar(p.params);
      return r ? ok(r) : erro(p.id, -32602, "Ferramenta desconhecida");
    }
    default:
      return erro(p.id, -32601, "Método desconhecido");
  }
}
