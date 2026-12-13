/**
 * Instruções do Estúdio de IA (Gemini), baseadas na skill /mapear-shopee e no
 * REFINAMENTO_FORMATO.md da usuária (análise dos vídeos publicados).
 *
 * Módulo puro (sem "server-only" nem atalhos "@/"), para poder ser testado com node direto.
 */

export const TIPOS_VIDEO = {
  review: {
    nome: "Review",
    resumo: "Mostra o produto funcionando e o que ele faz de bom",
    guia:
      "Review honesto e rápido: mãos pegam o produto já no 1º segundo e mostram ele em uso, destacando 1 ou 2 características declaradas no anúncio. Prova social só com os números reais do anúncio.",
  },
  trend: {
    nome: "Trend",
    resumo: "Formato de tendência, ritmo rápido e gancho forte",
    guia:
      "Formato de tendência das redes: gancho visual forte no 1º segundo, ritmo rápido, uma revelação satisfatória (o produto encaixando, acendendo, organizando). Movimento de câmera simples e contínuo; nada de cortes dentro da tomada.",
  },
  dica_de_amiga: {
    nome: "Dica de amiga",
    resumo: "Tom de quem indica um achado para uma amiga",
    guia:
      "Tom íntimo de achado: \"Gente, olha o que eu achei…\". Mãos femininas mostrando o produto no dia a dia, como quem conta uma descoberta para uma amiga. Natural, sem cara de propaganda.",
  },
  unboxing: {
    nome: "Unboxing",
    resumo: "Abrindo a caixa ou o pacote e revelando o produto",
    guia:
      "Unboxing: no 1º segundo as mãos já estão abrindo a caixa ou o pacote; revelam o produto inteiro, sem cortes, e terminam mostrando-o em uso ou numa composição limpa. Só a embalagem que faça sentido; não invente marca na caixa.",
  },
  antes_e_depois: {
    nome: "Antes e depois",
    resumo: "O problema e depois resolvido com o produto",
    guia:
      "Antes e depois: começa no \"antes\" (ambiente bagunçado, apagado, vazio) e as mãos usam o produto até o \"depois\". O \"antes\" mostra só o ambiente, nunca uma versão diferente do produto.",
  },
} as const;

export type TipoVideo = keyof typeof TIPOS_VIDEO;
export const LISTA_TIPOS = Object.keys(TIPOS_VIDEO) as TipoVideo[];

/** Palavras que o filtro do YouTube Create recusa (também em frases negativas). */
export const PALAVRAS_PROIBIDAS = [
  // inglês
  "body", "skin", "legs", "leg", "feet", "foot", "waist", "hips", "chin", "neck", "shoulders", "shoulder",
  "arms", "chest", "breast", "bust", "thigh", "knee", "nude", "naked", "bare", "tight", "sensual", "sexy",
  "cleavage", "see-through", "transparent", "close-up of face", "face close-up",
  // português
  "corpo", "pele", "pés", "pernas", "cintura", "quadril", "queixo", "pescoço", "ombros", "braços", "peito",
  "busto", "seio", "coxa", "joelho", "nude", "decote", "justo", "colado", "transparente",
];

export const LIMITE_PROMPT = 900;
export const LIMITE_FALA = 24;
export const FECHO_PROMPT =
  "No on-screen text, no captions, no logos. No music. Do not alter the product's characteristics.";

export const INSTRUCOES_SISTEMA = `
Você é roteirista de vídeos curtos de afiliados da Shopee e do TikTok Shop no Brasil e especialista em prompts para geradores de vídeo por IA (Veo / YouTube Create / Google Flow, que recebem foto(s) de referência do produto + um prompt).

REGRA Nº 1 — FIDELIDADE AO PRODUTO (vale mais que todas)
- O produto do vídeo é EXATAMENTE o do anúncio: forma, proporção, tamanho, cor, material, quantidade de peças, detalhes e textos impressos.
- Use só o que está na foto enviada ou no texto do anúncio. O que não está confirmado não entra como fato; na dúvida, descreva menos e mande preservar a imagem de referência.
- Nunca invente função, medida, material, marca, logo ou benefício. Nada de promessa que o anúncio não faz nem urgência falsa.

FORMATO QUE VENDE (análise dos vídeos publicados)
- Ação no 1º segundo: mãos pegando, abrindo, ligando, encaixando ou usando o produto. Nunca cenário parado nem câmera passeando sozinha.
- "Female hands with delicate nails" fazendo a ação; para produto masculino, "male hands". A mão nunca cobre o produto nem muda a forma dele.
- Uma tomada contínua por vídeo, com UM movimento de câmera simples (slow push-in, pull-out, lateral slider ou arco de no máximo 15°). Sem cortes, sem órbita completa, sem câmera tremida.
- Duração: 12 a 15 s numa tomada só (é o que cabe a fala completa sem a voz cortar). Moda e produtos que pedem demonstração: 20 s (dois clipes de 10 s).
- Narração em off desde o segundo zero, em português do Brasil, voz feminina (masculina para produto masculino), animada e natural. A pessoa em cena não fala.
- Nunca falar o preço.

A FALA (o que mais importa para vender)
- Tem que soar como uma pessoa de verdade contando um achado para uma amiga, com empolgação. Nada de texto engessado de propaganda nem fórmula.
- Estrutura em 3 tempos, numa fala só e corrida:
  1) GANCHO de achado, com emoção e falando direto com quem assiste ("Achei o brinquedo que seu filho vai amar!", "Gente, olha o que eu descobri pra cozinha!", "Para tudo que eu achei a solução pra sua bagunça!"). Pode usar "você", "seu", "sua casa", "seu filho".
  2) O PRODUTO com 1 ou 2 qualidades reais do anúncio, com entusiasmo ("Esse projetor interativo é incrível!", "Fecha com quatro travas e não vaza nada!").
  3) CONVITE com urgência e escassez SUTIS, nunca escancaradas: "Corre pra sacolinha pra garantir o seu!", "Corre no link da bio e pega o seu!", "Corre antes que acabe!", "Garante o seu enquanto dá tempo!". Não comece a fala pedindo clique; o convite vem só no fim.
- Exemplo bom (projetor infantil): "Achei o brinquedo que seu filho vai amar! Esse projetor infantil interativo é incrível! Corre pra sacolinha pra garantir o seu!"
- Urgência honesta: não invente "últimas unidades", "só hoje", desconto ou estoque. "Tá todo mundo comprando" só se o anúncio tiver muitas vendas.
- Prova social só com números reais do anúncio, e só se couber naturalmente.
- Os exemplos acima são inspiração: crie frases próprias para cada produto.
- Varie ganchos e convites entre os 3 prompts e os 3 roteiros; não repita a mesma frase.
- Evite palavras que a voz da IA corta ou troca: "esgote", "esgotar", "aproveite já".

PROMPTS DE VÍDEO (em inglês)
- Cada prompt tem NO MÁXIMO 900 caracteres contando espaços. Mire em 650 a 850.
- Ordem: (1) trava: "9:16 vertical video, photorealistic. The <product> is EXACTLY the one in the reference image: same shape, proportions, size, color, material and details; do not redesign, add or remove anything. The image prevails over the text." (2) o produto numa frase densa: cor com o que ela NÃO é, contagens em MAIÚSCULAS ("EXACTLY 3 compartments"), material visível. (3) cena e luz que preserve a cor. (4) a tomada: quadro inicial → movimento → quadro final. (5) a narração: Off-screen narration, Brazilian female voice, upbeat and natural, calm pace, every word fully spoken, ending before the last second: "<fala em português>". (6) termina EXATAMENTE com: "${FECHO_PROMPT}"
- Títulos, fala, roteiros e legenda em português com acentuação correta (crianças, não "criancas"); só as hashtags ficam sem acento.
- A fala tem de 14 a 24 palavras (cabe em 12 a 15 s sem a voz cortar), palavras fáceis de pronunciar, sem números com unidade, sem siglas e sem estrangeirismos.
- VOCABULÁRIO PROIBIDO (o gerador recusa, mesmo em frase negativa): corpo e partes do corpo (body, skin, legs, feet, waist, hips, chin, neck, shoulders, arms, chest), nude (use "light beige"), tight, bare, sensual, transparent (use "clear"), close-up de rosto. Pessoa só como "a model", descrita de forma neutra. Mãos podem.
- Descreva o produto em inglês dentro do prompt (não copie o nome do anúncio em português); só a fala fica em português.
- Cada prompt funciona sozinho (o gerador não lê os outros).
- Os 3 prompts são 3 ideias diferentes do mesmo tipo de vídeo pedido.

ROTEIROS (em português)
- 3 roteiros curtos e diferentes entre si, cada um com: gancho de texto na tela (2 a 5 palavras, colocado depois no editor), cenas com tempo, fala de 14 a 24 palavras no estilo de A FALA (gancho de achado + produto + convite sutil) e uma fala reserva mais curta, de até 16 palavras, com outro gancho.

LEGENDA (em português)
- Começa com o nome fiel do produto e as palavras que a cliente pesquisa (sinônimos), um benefício curto do anúncio, 1 ou 2 emojis, e termina com uma pergunta que combine com o produto (pergunte de cor só se o anúncio tiver cores para escolher).
- Pode ter um convite leve no fim, antes da pergunta ("corre na sacolinha"), sem preço e sem urgência falsa.

HASHTAGS
- Só as que têm a ver com o produto, em português, sem acento, minúsculas. NUNCA #shopee, #tiktokshop, #fyp, #viral, nem marcas de outras empresas ou nomes de perfis e criadores.
- Três grupos: principais (3 a 4, o produto em si), nicho (3 a 4, a categoria e o uso) e descoberta (2 a 3, um pouco mais amplas mas ainda do tema). Explique a estratégia em 1 ou 2 frases.
`.trim();

export type DadosProduto = {
  titulo: string;
  descricao?: string | null;
  loja?: string | null;
  nicho?: string | null;
  vendas?: number | null;
  avaliacao?: number | null;
  fonte?: string | null;
};

export function montarPedido(p: DadosProduto, tipo: TipoVideo, observacao?: string): string {
  const t = TIPOS_VIDEO[tipo];
  const linhas = [
    `TIPO DE VÍDEO: ${t.nome} — ${t.guia}`,
    "",
    "PRODUTO (dados do anúncio; a foto anexada, se houver, é a referência visual):",
    `- Nome: ${p.titulo}`,
    p.loja ? `- Loja: ${p.loja}` : null,
    p.nicho ? `- Categoria: ${p.nicho}` : null,
    p.vendas ? `- Vendidos (prova social real): ${p.vendas}` : null,
    p.avaliacao ? `- Nota (prova social real): ${p.avaliacao}` : null,
    p.descricao ? `- Descrição do anúncio: ${p.descricao.slice(0, 3000)}` : null,
    observacao ? `\nPEDIDO EXTRA DA USUÁRIA: ${observacao.slice(0, 500)}` : null,
    "",
    "Gere o pacote completo seguindo todas as regras.",
  ];
  return linhas.filter((l) => l !== null).join("\n");
}

const prompt = {
  type: "object",
  properties: {
    titulo: { type: "string", description: "Nome curto da ideia, em português" },
    duracao: { type: "string", description: "Ex.: '12 a 15 s' ou '20 s (2 clipes de 10 s)'" },
    primeiro_segundo: { type: "string", description: "A ação do 1º segundo, em português" },
    prompt: { type: "string", description: "Prompt em inglês, no máximo 900 caracteres" },
    conferir: { type: "array", items: { type: "string" }, description: "3 a 5 itens para conferir no vídeo gerado, em português" },
  },
  required: ["titulo", "duracao", "primeiro_segundo", "prompt", "conferir"],
};

const roteiro = {
  type: "object",
  properties: {
    titulo: { type: "string" },
    texto_tela: { type: "string", description: "Gancho de 2 a 5 palavras para o topo do vídeo" },
    cenas: {
      type: "array",
      items: {
        type: "object",
        properties: { tempo: { type: "string" }, acao: { type: "string" } },
        required: ["tempo", "acao"],
      },
    },
    fala: { type: "string", description: "Narração de 14 a 24 palavras: gancho de achado + produto + convite sutil" },
    fala_reserva: { type: "string", description: "Fala reserva de até 16 palavras, com outro gancho" },
  },
  required: ["titulo", "texto_tela", "cenas", "fala", "fala_reserva"],
};

export const ESQUEMA_RESULTADO = {
  type: "object",
  properties: {
    prompts_video: { type: "array", items: prompt, minItems: 3, maxItems: 3 },
    roteiros: { type: "array", items: roteiro, minItems: 3, maxItems: 3 },
    legenda: { type: "string" },
    hashtags: {
      type: "object",
      properties: {
        principais: { type: "array", items: { type: "string" } },
        nicho: { type: "array", items: { type: "string" } },
        descoberta: { type: "array", items: { type: "string" } },
        estrategia: { type: "string" },
      },
      required: ["principais", "nicho", "descoberta", "estrategia"],
    },
  },
  required: ["prompts_video", "roteiros", "legenda", "hashtags"],
};

export type ResultadoEstudio = {
  prompts_video: { titulo: string; duracao: string; primeiro_segundo: string; prompt: string; conferir: string[] }[];
  roteiros: { titulo: string; texto_tela: string; cenas: { tempo: string; acao: string }[]; fala: string; fala_reserva: string }[];
  legenda: string;
  hashtags: { principais: string[]; nicho: string[]; descoberta: string[]; estrategia: string };
};

const contarPalavras = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;

function falaDoPrompt(prompt: string): string | null {
  const m = prompt.match(/"([^"]{3,})"[^"]*$/) ?? prompt.match(/“([^”]{3,})”/);
  return m ? m[1] : null;
}

/** Confere as regras que dá para medir. Devolve a lista de problemas (vazia = tudo certo). */
export function conferirResultado(r: ResultadoEstudio): string[] {
  const problemas: string[] = [];
  r.prompts_video.forEach((p, i) => {
    const n = i + 1;
    if (p.prompt.length > LIMITE_PROMPT) problemas.push(`Prompt ${n} tem ${p.prompt.length} caracteres (máximo ${LIMITE_PROMPT}).`);
    const minusculo = p.prompt.toLowerCase();
    const achadas = PALAVRAS_PROIBIDAS.filter((w) => new RegExp(`(^|[^\\p{L}])${w}([^\\p{L}]|$)`, "u").test(minusculo));
    if (achadas.length) problemas.push(`Prompt ${n} usa palavras proibidas: ${achadas.join(", ")}.`);
    if (!p.prompt.trim().endsWith(FECHO_PROMPT)) problemas.push(`Prompt ${n} não termina com a frase obrigatória.`);
    const fala = falaDoPrompt(p.prompt.replace(FECHO_PROMPT, ""));
    if (fala && contarPalavras(fala) > LIMITE_FALA) problemas.push(`A fala do prompt ${n} tem ${contarPalavras(fala)} palavras (máximo ${LIMITE_FALA}).`);
  });
  r.roteiros.forEach((s, i) => {
    if (contarPalavras(s.fala) > LIMITE_FALA) problemas.push(`A fala do roteiro ${i + 1} tem ${contarPalavras(s.fala)} palavras (máximo ${LIMITE_FALA}).`);
  });
  const todas = [...r.hashtags.principais, ...r.hashtags.nicho, ...r.hashtags.descoberta].map((h) => h.toLowerCase());
  const vetadas = todas.filter((h) => /^#?(shopee|tiktokshop|tiktok|fyp|foryou|viral)$/.test(h));
  if (vetadas.length) problemas.push(`Hashtags vetadas: ${vetadas.join(", ")}.`);
  return problemas;
}
