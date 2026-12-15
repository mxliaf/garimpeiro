import "server-only";
import { ThinkingLevel, type Part } from "@google/genai";
import { gemini, MODELO_GEMINI, MODELO_RAPIDO } from "@/lib/gemini";
import { baixarFotos, contarFotos } from "./ficha";
import {
  ESQUEMA_RESULTADO,
  FECHO_PROMPT,
  DESTINOS,
  PALAVRAS_PROIBIDAS,
  INSTRUCOES_SISTEMA,
  NARRACAO_CURTA,
  TRAVA_CURTA,
  conferirResultado,
  encaixarPrompt,
  garantirCenaDoTipo,
  garantirFraseDoProduto,
  suavizarTermosDeRoupa,
  zerarTempos,
  montarPedido,
  type DadosProduto,
  type Destino,
  type EstiloVisual,
  type PacoteAnterior,
  type ResultadoEstudio,
  type TipoVideo,
} from "./instrucoes";

export type Modo = "caprichado" | "rapido";

export type PacoteGerado = {
  resultado: ResultadoEstudio;
  modelo: string;
  avisos: string[];
  usouFoto: boolean;
  fotosUsadas: number;
};

function modeloOcupado(erro: unknown): boolean {
  const texto = erro instanceof Error ? erro.message : String(erro);
  const status = (erro as { status?: number })?.status;
  return status === 503 || status === 429 || /UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded/i.test(texto);
}

function lerJson(texto: string | undefined): ResultadoEstudio {
  const r = JSON.parse(texto ?? "") as ResultadoEstudio;
  if (!Array.isArray(r?.prompts_video) || !r.prompts_video.length || !Array.isArray(r?.storyboard) || !r?.hashtags) {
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
  r.prompts_video = r.prompts_video.slice(0, 2).map((p, i) => ({ ...p, clipe: i + 1, prompt: p.prompt.trim() }));
  r.storyboard = r.storyboard.slice(0, 6).map((q, i) => ({ ...q, numero: i + 1 }));
  r.observacoes = r.observacoes?.trim() ?? "";
  return r;
}

async function chamar(modelo: string, partes: Part[], prazoMs: number): Promise<ResultadoEstudio> {
  try {
    return await chamarUmaVez(modelo, partes, prazoMs);
  } catch (erro) {
    // picos de "high demand" costumam passar em segundos: tenta de novo uma vez
    if ((erro as { status?: number })?.status !== 503) throw erro;
    await new Promise((ok) => setTimeout(ok, 4000));
    return chamarUmaVez(modelo, partes, prazoMs);
  }
}

async function chamarUmaVez(modelo: string, partes: Part[], prazoMs: number) {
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

/** Encurta ou limpa só o texto do prompt (mais certeiro que pedir o pacote inteiro de novo). */
async function ajustarPrompts(r: ResultadoEstudio, destino: Destino, frase?: string): Promise<ResultadoEstudio> {
  const limite = DESTINOS[destino].limite;
  const prompts = await Promise.all(
    r.prompts_video.map(async (p) => {
      const problemas = conferirResultado({ ...r, prompts_video: [p], fala: "" }, destino, frase).filter((x) => x.startsWith("O prompt"));
      if (!problemas.length) return p;
      for (let tentativa = 0; tentativa < 2; tentativa++) {
        try {
          const resposta = await gemini().models.generateContent({
            model: MODELO_RAPIDO,
            contents: [
              {
                role: "user",
                parts: [
                  {
                    text: [
                      "Reescreva este prompt de vídeo em inglês corrigindo os problemas abaixo. Devolva SÓ o prompt, sem aspas extras nem comentários.",
                      destino === "google_flow"
                        ? "- Tamanho entre 1.600 e 2.700 caracteres contando espaços. Se estiver curto, detalhe com base no storyboard abaixo: produto (cor, material, acabamento), cenário, luz, câmera (lente, altura, um único movimento contínuo), cada quadro com seu tempo e ação, e o som ambiente. Se estiver longo, corte adjetivos."
                        : `- Máximo ${limite - 80} caracteres contando espaços: corte adjetivos, deixe o cenário em até 8 palavras e junte as ações em 3 trechos de tempo; mantenha a ordem das ações.`,
                      destino === "google_flow"
                        ? "- Mantenha IGUAIS: a primeira frase de trava, a narração entre aspas (em português) e a frase final."
                        : `- Comece com esta trava curta (troque <product> pelo nome curto em inglês): ${TRAVA_CURTA}\n- A narração usa esta abertura curta: ${NARRACAO_CURTA} "<a mesma fala entre aspas, em português, sem mudar nenhuma palavra>"`,
                      destino === "google_flow" && frase
                        ? `- Logo depois da primeira frase, o prompt precisa trazer EXATAMENTE esta frase do produto, inteira, começando com "Product: ": ${frase}`
                        : "",
                      `- Nunca use: ${PALAVRAS_PROIBIDAS.filter((w) => /^[a-z -]+$/.test(w)).join(", ")}. Troque por mãos, produto ou cenário.`,
                      `- Termine EXATAMENTE com: ${FECHO_PROMPT}`,
                      "Problemas:",
                      ...problemas.map((x) => `- ${x}`),
                      "",
                      destino === "google_flow" ? `STORYBOARD (para tirar detalhes):\n${JSON.stringify(r.storyboard)}\n\nPROMPT:` : "",
                      p.prompt,
                    ].join("\n"),
                  },
                ],
              },
            ],
            config: { temperature: 0.3, thinkingConfig: { thinkingLevel: ThinkingLevel.LOW }, abortSignal: AbortSignal.timeout(30_000) },
          });
          const novo = (resposta.text ?? "").trim().replace(/^```\w*\s*|\s*```$/g, "");
          const candidato = { ...p, prompt: novo.endsWith(FECHO_PROMPT) ? novo : `${novo.replace(/\s+$/, "")} ${FECHO_PROMPT}` };
          const restantes = conferirResultado({ ...r, prompts_video: [candidato], fala: "" }, destino, frase).filter((x) =>
            x.startsWith("O prompt"),
          );
          if (restantes.length === 0) return candidato;
        } catch {
          /* tenta de novo ou fica o original com aviso */
        }
      }
      return p;
    }),
  );
  return { ...r, prompts_video: prompts };
}

/**
 * Gera o storyboard de 6 quadros no estilo pedido e, a partir dele, os prompts de vídeo
 * (inglês, 9:16), o prompt da imagem do storyboard, legenda e hashtags.
 * Com `anterior`, ajusta a versão anterior conforme o pedido da usuária (refinar).
 * Confere as regras medíveis (900 caracteres, palavras proibidas, fala ≤ 24 palavras);
 * se alguma falhar, pede uma correção rápida ao modelo lite.
 */
export async function gerarPacote(opcoes: {
  produto: DadosProduto;
  /** fotos do anúncio, a capa primeiro */
  fotos?: string[];
  /** de que é cada foto (ex.: "Cor: Dourado") */
  legendas?: Record<string, string>;
  /** o que a IA viu nas fotos (corrigível pela usuária) */
  ficha?: { texto: string; frase_en: string } | null;
  tipo: TipoVideo;
  estilo: EstiloVisual;
  destino: Destino;
  modo: Modo;
  observacao?: string;
  anterior?: PacoteAnterior;
  /** imagens que a usuária anexou como inspiração (não são o produto) */
  referencias?: { mimeType: string; data: string }[];
}): Promise<PacoteGerado> {
  let modelo = opcoes.modo === "rapido" ? MODELO_RAPIDO : MODELO_GEMINI;
  const imagens = await baixarFotos(opcoes.fotos ?? [], undefined, opcoes.legendas);
  const nFotos = contarFotos(imagens);
  const referencias = (opcoes.referencias ?? []).flatMap((r, i): Part[] => [
    { text: `Referência da usuária ${i + 1} (inspiração de cena, pose ou enquadramento; NÃO é o produto):` },
    { inlineData: r },
  ]);
  const partes: Part[] = [
    ...imagens,
    ...referencias,
    {
      text: montarPedido(opcoes.produto, opcoes.tipo, opcoes.estilo, opcoes.destino, opcoes.observacao, opcoes.anterior, {
        ficha: opcoes.ficha ?? undefined,
        fotos: nFotos,
        referencias: opcoes.referencias?.length,
      }),
    },
  ];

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
  const frase = opcoes.ficha?.frase_en;
  const limite = DESTINOS[opcoes.destino].limite;
  // garantia final do tamanho: se a IA não conseguiu encurtar, o app encaixa sem perder trava, fala e frase final
  const encaixar = (r: ResultadoEstudio): ResultadoEstudio => ({
    ...r,
    prompt_storyboard_imagem: suavizarTermosDeRoupa(r.prompt_storyboard_imagem),
    prompts_video: r.prompts_video.map((p) => {
      let texto = suavizarTermosDeRoupa(garantirFraseDoProduto(p.prompt, frase, limite));
      if (r.prompts_video.length > 1) texto = zerarTempos(texto);
      texto = garantirCenaDoTipo(texto, opcoes.tipo);
      return { ...p, prompt: texto.length > limite ? encaixarPrompt(texto, limite) : texto };
    }),
  });
  resultado = encaixar(await ajustarPrompts(resultado, opcoes.destino, frase));
  let problemas = conferirResultado(resultado, opcoes.destino, frase);

  if (problemas.length) {
    try {
      let corrigido = await chamar(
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
      const restantes = conferirResultado((corrigido = encaixar(corrigido)), opcoes.destino, frase);
      if (restantes.length < problemas.length) {
        resultado = corrigido;
        problemas = restantes;
      }
    } catch {
      /* a correção é um extra; se falhar, fica o original com os avisos */
    }
  }

  return { resultado, modelo, avisos: [...avisosExtras, ...problemas], usouFoto: nFotos > 0, fotosUsadas: nFotos };
}
