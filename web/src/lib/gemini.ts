import "server-only";
import { GoogleGenAI } from "@google/genai";
import { env } from "@/lib/env";

/** Modelos grátis do Gemini. Dá para trocar sem mexer no código (variáveis na Vercel / .env.local). */
export const MODELO_GEMINI = process.env.GEMINI_MODEL || "gemini-flash-latest"; // textos criativos (Etapa 3)
export const MODELO_RAPIDO = process.env.GEMINI_MODEL_RAPIDO || "gemini-flash-lite-latest"; // ler páginas: ~1 s

let cliente: GoogleGenAI | null = null;
export function gemini(): GoogleGenAI {
  // v1beta: é onde ficam os apelidos "-latest" e a saída em JSON com esquema
  cliente ??= new GoogleGenAI({ apiKey: env("GEMINI_API_KEY"), apiVersion: "v1beta" });
  return cliente;
}

/** Campos que o Gemini tenta achar no texto de uma página de produto. */
export type ProdutoExtraido = {
  titulo?: string;
  preco?: number;
  preco_original?: number;
  comissao_pct?: number;
  comissao_valor?: number;
  vendas?: number;
  avaliacao?: number;
  loja?: string;
  nicho?: string;
  descricao?: string;
};

const ESQUEMA = {
  type: "object",
  properties: {
    titulo: { type: "string", description: "Nome do produto, como aparece no anúncio" },
    preco: { type: "number", description: "Preço atual em reais" },
    preco_original: { type: "number", description: "Preço antes do desconto, se houver" },
    comissao_pct: { type: "number", description: "Comissão de afiliado em %, ex.: 12.5" },
    comissao_valor: { type: "number", description: "Comissão de afiliado em reais por venda" },
    vendas: { type: "number", description: "Quantidade vendida; '3,3 mil' = 3300" },
    avaliacao: { type: "number", description: "Nota de 0 a 5" },
    loja: { type: "string", description: "Nome da loja ou vendedor" },
    nicho: { type: "string", description: "Categoria curta em português, ex.: casa, beleza, cozinha, pet" },
    descricao: { type: "string", description: "Resumo do produto em até 3 frases, em português" },
  },
};

/**
 * Lê o texto copiado de uma página da Shopee ou do TikTok Shop e devolve os dados do produto principal.
 * Devolve null se o Gemini falhar ou demorar; quem chama decide o que fazer.
 */
export async function estruturarProduto(texto: string, fonte: string, endereco?: string): Promise<ProdutoExtraido | null> {
  try {
    const resposta = await gemini().models.generateContent({
      model: MODELO_RAPIDO,
      contents: [
        `Página de produto (${fonte})${endereco ? ` em ${endereco}` : ""}.`,
        "Extraia os dados do produto PRINCIPAL da página. Ignore produtos recomendados, anúncios e menus.",
        "Use só o que está escrito no texto; deixe de fora o campo que não aparecer. Números sem símbolo de moeda.",
        "--- TEXTO DA PÁGINA ---",
        texto.slice(0, 15_000),
      ].join("\n"),
      config: {
        responseMimeType: "application/json",
        responseJsonSchema: ESQUEMA,
        temperature: 0,
        abortSignal: AbortSignal.timeout(25_000),
      },
    });
    const dados = JSON.parse(resposta.text ?? "{}") as ProdutoExtraido;
    return typeof dados === "object" && dados ? dados : null;
  } catch (erro) {
    console.error("gemini: não consegui estruturar o produto", erro instanceof Error ? erro.message : erro);
    return null;
  }
}
