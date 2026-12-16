import "server-only";
import { GoogleGenAI } from "@google/genai";
import { env } from "@/lib/env";
import { LISTA_NICHOS } from "@/lib/nichos";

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
    nicho: { type: "string", enum: LISTA_NICHOS, description: "Categoria do produto" },
    descricao: { type: "string", description: "O que o produto é e para que serve, em até 3 frases, em português, só com o que está escrito. Sem falar de preço, desconto, vendas ou nota." },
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

export type PrintLido = ProdutoExtraido & {
  fonte?: "shopee" | "tiktok" | "manual";
  /** "74 Afiliados promoveram" (só aparece no aplicativo da Shopee). */
  afiliados?: number;
  /** Onde está a foto do produto no print: [y0, x0, y1, x1] de 0 a 1000. */
  foto?: number[];
};

const ESQUEMA_PRINT = {
  type: "object",
  properties: {
    ...ESQUEMA.properties,
    fonte: { type: "string", enum: ["shopee", "tiktok", "manual"], description: "De qual app é o print" },
    afiliados: { type: "integer", description: "Número de 'Afiliados promoveram' (ex.: '74 Afiliados promoveram' = 74). Omita se não aparecer." },
    foto: {
      type: "array",
      items: { type: "integer" },
      description: "Caixa da FOTO PRINCIPAL do produto no print, [ymin, xmin, ymax, xmax] normalizada de 0 a 1000. Só a foto, sem textos nem botões. Omita se não houver foto.",
    },
  },
};

/** Lê um print (Shopee, TikTok Shop, painel de afiliados) e devolve os dados e onde está a foto do produto. */
export async function lerPrintProduto(imagemBase64: string, mime: string): Promise<PrintLido | null> {
  try {
    const resposta = await gemini().models.generateContent({
      model: MODELO_RAPIDO,
      contents: [
        {
          role: "user",
          parts: [
            { inlineData: { mimeType: mime, data: imagemBase64 } },
            {
              text: [
                "Este é um print de uma página de produto (Shopee, TikTok Shop ou painel de afiliados).",
                "Extraia os dados do produto PRINCIPAL. Use só o que está escrito; deixe de fora o que não aparecer.",
                "Números sem símbolo de moeda; '3,3 mil vendidos' = 3300; comissão em % e em reais se aparecerem.",
                "Se aparecer 'N Afiliados promoveram', guarde N em afiliados.",
                "Marque também a caixa da foto principal do produto.",
              ].join("\n"),
            },
          ],
        },
      ],
      config: {
        responseMimeType: "application/json",
        responseJsonSchema: ESQUEMA_PRINT,
        temperature: 0,
        abortSignal: AbortSignal.timeout(40_000),
      },
    });
    const dados = JSON.parse(resposta.text ?? "{}") as PrintLido;
    return typeof dados === "object" && dados ? dados : null;
  } catch (erro) {
    console.error("gemini: não consegui ler o print", erro instanceof Error ? erro.message : erro);
    return null;
  }
}

export type AfiliadosLidos = { afiliados?: number; vendas?: number; titulo?: string };

const ESQUEMA_AFILIADOS = {
  type: "object",
  properties: {
    afiliados: { type: "integer", description: "O número em 'N Afiliados promoveram'. Ex.: '74 Afiliados promoveram' = 74; '1,2mil Afiliados promoveram' = 1200." },
    vendas: { type: "integer", description: "O número de vendidos do produto. Ex.: '1mil+ Vendido' = 1000; '10mil+ vendidos' = 10000; '3,3mil vendidos' = 3300; '845 vendidos' = 845." },
    titulo: { type: "string", description: "Nome do produto, como aparece no print" },
  },
};

/** Lê, no print do aplicativo da Shopee, quantos afiliados promoveram e quantos foram vendidos. */
export async function lerPrintAfiliados(imagemBase64: string, mime: string): Promise<AfiliadosLidos | null> {
  // o Gemini grátis às vezes fica lotado (503): tenta o outro modelo antes de desistir
  for (const modelo of [...new Set([MODELO_RAPIDO, MODELO_GEMINI])]) {
    try {
      const resposta = await gemini().models.generateContent({
        model: modelo,
        contents: [
          {
            role: "user",
            parts: [
              { inlineData: { mimeType: mime, data: imagemBase64 } },
              {
                text: [
                  "Print da página de um produto no aplicativo da Shopee (área de afiliados).",
                  "Perto do preço aparece uma linha como: '74 Afiliados promoveram | ★4.8 | 1mil+ Vendido'.",
                  "Devolva o número de afiliados que promoveram e o número de vendidos. Use só o que está escrito; omita o que não aparecer.",
                ].join("\n"),
              },
            ],
          },
        ],
        config: {
          responseMimeType: "application/json",
          responseJsonSchema: ESQUEMA_AFILIADOS,
          temperature: 0,
          abortSignal: AbortSignal.timeout(40_000),
        },
      });
      const dados = JSON.parse(resposta.text ?? "{}") as AfiliadosLidos;
      return typeof dados === "object" && dados ? dados : null;
    } catch (erro) {
      console.error(`gemini (${modelo}): não consegui ler os afiliados do print`, erro instanceof Error ? erro.message : erro);
    }
  }
  return null;
}
