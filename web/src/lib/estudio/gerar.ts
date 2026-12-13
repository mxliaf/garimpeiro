import "server-only";
import { ThinkingLevel, type Part } from "@google/genai";
import { gemini, MODELO_GEMINI, MODELO_RAPIDO } from "@/lib/gemini";
import {
  ESQUEMA_RESULTADO,
  INSTRUCOES_SISTEMA,
  conferirResultado,
  montarPedido,
  type DadosProduto,
  type ResultadoEstudio,
  type TipoVideo,
} from "./instrucoes";

export type Modo = "caprichado" | "rapido";

export type PacoteGerado = {
  resultado: ResultadoEstudio;
  modelo: string;
  avisos: string[];
  usouFoto: boolean;
};

const LIMITE_FOTO = 5 * 1024 * 1024;

/** Baixa a foto do produto para o Gemini olhar (fidelidade). Falhou? Segue só com o texto. */
async function fotoDoProduto(url?: string | null): Promise<Part | null> {
  if (!url || !url.startsWith("https://")) return null;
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
}

function modeloOcupado(erro: unknown): boolean {
  const texto = erro instanceof Error ? erro.message : String(erro);
  const status = (erro as { status?: number })?.status;
  return status === 503 || status === 429 || /UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded/i.test(texto);
}

function lerJson(texto: string | undefined): ResultadoEstudio {
  const r = JSON.parse(texto ?? "") as ResultadoEstudio;
  if (!Array.isArray(r?.prompts_video) || !Array.isArray(r?.roteiros) || !r?.hashtags) {
    throw new Error("Resposta da IA veio incompleta.");
  }
  // hashtags sempre no mesmo formato: sem "#", minúsculas, sem espaços (o app põe o "#" na hora de mostrar)
  const limpar = (lista: string[] = []) =>
    [...new Set(lista.map((h) => h.replace(/^#+/, "").replace(/\s+/g, "").toLowerCase()).filter(Boolean))];
  r.hashtags = {
    principais: limpar(r.hashtags.principais),
    nicho: limpar(r.hashtags.nicho),
    descoberta: limpar(r.hashtags.descoberta),
    estrategia: r.hashtags.estrategia ?? "",
  };
  r.prompts_video = r.prompts_video.slice(0, 3).map((p) => ({ ...p, prompt: p.prompt.trim() }));
  r.roteiros = r.roteiros.slice(0, 3);
  return r;
}

async function chamar(modelo: string, partes: Part[], prazoMs: number) {
  const resposta = await gemini().models.generateContent({
    model: modelo,
    contents: [{ role: "user", parts: partes }],
    config: {
      systemInstruction: INSTRUCOES_SISTEMA,
      responseMimeType: "application/json",
      responseJsonSchema: ESQUEMA_RESULTADO,
      temperature: 0.8,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      abortSignal: AbortSignal.timeout(prazoMs),
    },
  });
  return lerJson(resposta.text);
}

/**
 * Gera 3 prompts de vídeo (inglês, 9:16), 3 roteiros, legenda e hashtags.
 * Confere as regras medíveis (900 caracteres, palavras proibidas, fala ≤ 18 palavras);
 * se alguma falhar, pede uma correção rápida ao modelo lite.
 */
export async function gerarPacote(opcoes: {
  produto: DadosProduto;
  imagemUrl?: string | null;
  tipo: TipoVideo;
  modo: Modo;
  observacao?: string;
}): Promise<PacoteGerado> {
  let modelo = opcoes.modo === "rapido" ? MODELO_RAPIDO : MODELO_GEMINI;
  const foto = await fotoDoProduto(opcoes.imagemUrl);
  const partes: Part[] = [{ text: montarPedido(opcoes.produto, opcoes.tipo, opcoes.observacao) }];
  if (foto) partes.unshift(foto);

  const avisosExtras: string[] = [];
  let resultado: ResultadoEstudio;
  try {
    resultado = await chamar(modelo, partes, opcoes.modo === "rapido" ? 60_000 : 240_000);
  } catch (erro) {
    // No plano grátis o modelo maior às vezes fica lotado (503) ou no limite (429): cai para o rápido.
    if (modelo === MODELO_RAPIDO || !modeloOcupado(erro)) throw erro;
    modelo = MODELO_RAPIDO;
    avisosExtras.push("O modo Caprichado estava lotado no Gemini agora, então este pacote saiu no modo Rápido.");
    resultado = await chamar(modelo, partes, 60_000);
  }
  let problemas = conferirResultado(resultado);

  if (problemas.length) {
    try {
      const corrigido = await chamar(
        MODELO_RAPIDO,
        [
          {
            text: [
              "Corrija SÓ estes problemas no pacote abaixo e devolva o pacote inteiro no mesmo formato.",
              "Mantenha todo o resto igual. Problemas:",
              ...problemas.map((p) => `- ${p}`),
              "",
              JSON.stringify(resultado),
            ].join("\n"),
          },
        ],
        60_000,
      );
      const restantes = conferirResultado(corrigido);
      if (restantes.length < problemas.length) {
        resultado = corrigido;
        problemas = restantes;
      }
    } catch {
      /* a correção é um extra; se falhar, fica o original com os avisos */
    }
  }

  return { resultado, modelo, avisos: [...avisosExtras, ...problemas], usouFoto: Boolean(foto) };
}
