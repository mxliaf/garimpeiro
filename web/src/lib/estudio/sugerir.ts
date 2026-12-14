import "server-only";
import { ThinkingLevel, type Part } from "@google/genai";
import { gemini, MODELO_GEMINI, MODELO_RAPIDO } from "@/lib/gemini";
import { baixarFotos } from "./ficha";
import {
  CENA_CALCADO,
  ESTILOS,
  LISTA_ESTILOS,
  LISTA_TIPOS,
  TIPOS_VIDEO,
  ehCalcado,
  ehRoupa,
  type DadosProduto,
  type EstiloVisual,
  type TipoVideo,
} from "./instrucoes";

/**
 * Antes de gerar: a IA lê o produto (dados, ficha visual e 2 fotos) e sugere o tipo de vídeo,
 * o estilo visual e um pedido extra com ideias de cena que vão além das opções da tela.
 */

export type SugestaoEstudio = {
  tipo: TipoVideo;
  estilo: EstiloVisual;
  modo: "caprichado" | "rapido";
  motivo: string;
  /** vai para o "Pedido extra" quando a usuária escolhe a sugestão */
  pedido_extra: string;
  /** ideias a mais, que ela pode somar ao pedido uma a uma */
  ideias: string[];
  gerada_em: string;
};

const ESQUEMA = {
  type: "object",
  properties: {
    motivo: { type: "string", description: "Em português, 1 ou 2 frases: por que essa combinação vende melhor este produto" },
    tipo: { type: "string", enum: LISTA_TIPOS },
    estilo: { type: "string", enum: LISTA_ESTILOS },
    modo: { type: "string", enum: ["caprichado", "rapido"] },
    pedido_extra: {
      type: "string",
      description:
        "Em português, até 380 caracteres: a ideia de cena concreta para o vídeo (cenário, suporte ou expositor, ação das mãos, ângulo, gancho visual), escrita como um pedido para o roteirista",
    },
    ideias: {
      type: "array",
      items: { type: "string" },
      minItems: 2,
      maxItems: 3,
      description: "Em português, 2 ou 3 ideias curtas (até 90 caracteres cada) diferentes do pedido_extra, para somar se a usuária quiser",
    },
  },
  required: ["motivo", "tipo", "estilo", "modo", "pedido_extra", "ideias"],
};

function pedido(p: DadosProduto, ficha?: string | null, ideia?: string | null) {
  return [
    "Você planeja vídeos curtos de afiliados (Shopee e TikTok Shop, Brasil) gerados por IA a partir das fotos do produto.",
    "Leia o produto e escolha a combinação que mais vende ESTE produto num vídeo vertical de 12 a 20 s.",
    "",
    "TIPOS DE VÍDEO:",
    ...LISTA_TIPOS.map((t) => `- ${t}: ${TIPOS_VIDEO[t].nome} — ${TIPOS_VIDEO[t].guia}`),
    "",
    "ESTILOS VISUAIS:",
    ...LISTA_ESTILOS.map((e) => `- ${e}: ${ESTILOS[e].nome} — ${ESTILOS[e].guia}`),
    "",
    "MODO: caprichado (modelo maior, ~1 min, melhor para produto com detalhes) ou rapido (~10 s, bom para produto simples).",
    "",
    "PRODUTO:",
    `- Nome: ${p.titulo}`,
    p.nicho ? `- Categoria: ${p.nicho}` : null,
    p.vendas ? `- Vendidos: ${p.vendas}` : null,
    p.descricao ? `- Descrição do anúncio: ${p.descricao.slice(0, 1500)}` : null,
    p.detalhes ? `- Detalhes do anúncio:\n${p.detalhes.slice(0, 1200)}` : null,
    ficha ? `- O que a IA viu nas fotos:\n${ficha.slice(0, 2500)}` : null,
    ideia ? `- Ideia de vídeo que a usuária anotou (aproveite se for boa): ${ideia.slice(0, 400)}` : null,
    ehCalcado(p)
      ? `\nESTE PRODUTO É CALÇADO: para salto, sandália e sapato, os tipos calcando_close (sentada calçando e fechando a fivela, câmera no chão, depois se levanta) e pov_calcado (ela filma de cima o calçado no pé, apontando os detalhes) costumam vender mais. Use o expositor giratório abaixo como alternativa ou para calçado sem graça no pé.\n${CENA_CALCADO}`
      : null,
    ehRoupa(p)
      ? "\nESTE PRODUTO É ROUPA DE VESTIR: o tipo provador_espelho costuma vender mais (modelo vestindo a peça na frente do espelho, celular cobrindo o rosto, mão passando no tecido). Prefira ele, a não ser que as fotos mostrem algo que funcione melhor de outro jeito."
      : null,
    "",
    "REGRAS:",
    "- O pedido_extra e as ideias vão além das opções: sugira cenário específico, suporte ou expositor, ação das mãos, ângulo, gancho visual do 1º segundo e o detalhe do produto que merece close.",
    "- Tudo tem que ser filmável por IA numa tomada contínua, sem mudar o produto, sem texto na tela, sem música e sem mostrar partes do corpo além das mãos (o gerador recusa). As exceções são o tipo provador_espelho, em que a modelo aparece vestida e com o celular cobrindo o rosto (não serve para lingerie, biquíni, maiô nem roupa infantil), e os tipos calcando_close e pov_calcado, em que o calçado aparece no pé, com o quadro só na altura do chão e sem rosto.",
    "- Não invente função, medida ou benefício que o anúncio não tem.",
    "- motivo, pedido_extra e ideias em português do Brasil, sem termos em inglês (escreva \"suporte de acrílico cristal\", \"expositor giratório espelhado\").",
  ]
    .filter((l) => l !== null)
    .join("\n");
}

export async function sugerirOpcoes(
  produto: DadosProduto & { fotos?: string[] },
  extras: { ficha?: string | null; ideia?: string | null } = {},
): Promise<SugestaoEstudio> {
  const fotos = await baixarFotos(produto.fotos ?? [], 2);
  const partes: Part[] = [...fotos, { text: pedido(produto, extras.ficha, extras.ideia) }];
  let ultimoErro: unknown;
  for (const modelo of [MODELO_GEMINI, MODELO_RAPIDO]) {
    try {
      const resposta = await gemini().models.generateContent({
        model: modelo,
        contents: [{ role: "user", parts: partes }],
        config: {
          responseMimeType: "application/json",
          responseJsonSchema: ESQUEMA,
          temperature: 0.7,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          abortSignal: AbortSignal.timeout(45_000),
        },
      });
      const s = JSON.parse(resposta.text ?? "") as Omit<SugestaoEstudio, "gerada_em">;
      if (!LISTA_TIPOS.includes(s.tipo) || !LISTA_ESTILOS.includes(s.estilo)) throw new Error("Sugestão fora das opções.");
      return {
        tipo: s.tipo,
        estilo: s.estilo,
        modo: s.modo === "rapido" ? "rapido" : "caprichado",
        motivo: String(s.motivo ?? "").trim().slice(0, 400),
        pedido_extra: String(s.pedido_extra ?? "").trim().slice(0, 500),
        ideias: (Array.isArray(s.ideias) ? s.ideias : []).map((i) => String(i).trim().slice(0, 140)).filter(Boolean).slice(0, 3),
        gerada_em: new Date().toISOString(),
      };
    } catch (erro) {
      ultimoErro = erro;
    }
  }
  throw ultimoErro;
}

export function sugestaoDe(brutos: unknown): SugestaoEstudio | null {
  const s = (brutos as Record<string, unknown> | null)?.sugestao_estudio as SugestaoEstudio | undefined;
  return s && LISTA_TIPOS.includes(s.tipo) && LISTA_ESTILOS.includes(s.estilo) ? s : null;
}
