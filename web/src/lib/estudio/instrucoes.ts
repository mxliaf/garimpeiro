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
    roteiro:
      "1) mãos pegam o produto, que entra inteiro no quadro; 2) detalhe da 1ª característica real; 3) o produto em uso; 4) o resultado do uso; 5) detalhe da 2ª característica ou do acabamento; 6) o produto em destaque, pronto para a compra.",
  },
  trend: {
    nome: "Trend",
    resumo: "Formato de tendência, ritmo rápido e gancho forte",
    guia:
      "Formato de tendência das redes: gancho visual forte no 1º segundo, ritmo rápido, uma revelação satisfatória (o produto encaixando, acendendo, organizando). Movimento de câmera simples e contínuo; nada de cortes dentro da tomada.",
    roteiro:
      "1) gancho visual inesperado com o produto; 2) preparação rápida; 3) a ação que cria expectativa; 4) a revelação satisfatória; 5) o efeito visto de mais perto; 6) quadro final que dá vontade de ver de novo (fecha em loop com o 1º).",
  },
  dica_de_amiga: {
    nome: "Dica de amiga",
    resumo: "Tom de quem indica um achado para uma amiga",
    guia:
      "Tom íntimo de achado: \"Gente, olha o que eu achei…\". Mãos femininas mostrando o produto no dia a dia, como quem conta uma descoberta para uma amiga. Natural, sem cara de propaganda.",
    roteiro:
      "1) as mãos trazem o produto para perto, como quem mostra um achado; 2) o produto no cantinho da casa onde é usado; 3) usando no dia a dia; 4) o detalhe que convenceu; 5) o momento de alívio ou prazer de usar; 6) o produto bonito no lugar dele.",
  },
  unboxing: {
    nome: "Unboxing",
    resumo: "Abrindo a caixa ou o pacote e revelando o produto",
    guia:
      "Unboxing: no 1º segundo as mãos já estão abrindo a caixa ou o pacote; revelam o produto inteiro, sem cortes, e terminam mostrando-o em uso ou numa composição limpa. Só a embalagem que faça sentido; não invente marca na caixa.",
    roteiro:
      "1) mãos abrindo a caixa ou o pacote; 2) afastando o papel e espiando o produto; 3) tirando o produto inteiro; 4) girando o produto nas mãos para mostrar os detalhes; 5) o produto em uso; 6) composição final com o produto em destaque.",
  },
  antes_e_depois: {
    nome: "Antes e depois",
    resumo: "O problema e depois resolvido com o produto",
    guia:
      "Antes e depois: começa no \"antes\" (ambiente bagunçado, apagado, vazio) e as mãos usam o produto até o \"depois\". O \"antes\" mostra só o ambiente, nunca uma versão diferente do produto.",
    roteiro:
      "1) o \"antes\": o problema no ambiente, já com as mãos entrando; 2) as mãos pegam o produto; 3) começam a usar; 4) a transformação acontecendo; 5) o \"depois\" revelado; 6) o resultado final com o produto em destaque.",
  },
  provador_espelho: {
    nome: "Provador no espelho",
    resumo: "Roupa vestida, filmada no espelho com o celular",
    guia:
      "Para roupa e conjuntinho: uma modelo vestindo a peça se filma num espelho grande, com o celular na frente do rosto (o rosto não aparece), e a mão livre passa no tecido mostrando textura, caimento e detalhes. A fala abre chamando atenção para a peça (\"Gente, olha esse conjuntinho maravilhoso…\") e cita o tecido e o conforto do anúncio.",
    roteiro:
      "1) a modelo já vestida de frente para o espelho, celular cobrindo o rosto, o look inteiro no reflexo e a mão livre já no tecido; 2) a mão desliza pela parte de cima, mostrando a textura e o caimento; 3) chega mais perto do espelho para o detalhe (costura, botão, alça, estampa); 4) vira de lado devagar, mostrando o caimento de lado e de costas; 5) a mão mostra a parte de baixo ou o 2º detalhe; 6) volta de frente, ajeita a peça e fecha com o look inteiro.",
  },
  calcando_close: {
    nome: "Calçando no close",
    resumo: "Sentada calçando, câmera na altura do chão",
    guia:
      "Para sapato, sandália e salto: câmera parada na altura do chão mostrando só o calçado e a barra da calça. Ela, sentada, calça e fecha a fivela enquanto a fala conta as medidas reais e como ele encaixa e firma no pé; no fim, se levanta para mostrar o calçado em pé. Rosto nunca aparece.",
    roteiro:
      "1) sentada na beira do sofá, um pé já calçado e o outro calçado na mão, câmera no chão de frente; 2) as mãos encaixam o calçado e ele entra certinho; 3) os dedos fecham a fivela ou ajustam a tira; 4) ainda sentada, cruza um calçado sobre o outro apoiado na ponta e gira de leve, mostrando o salto de lado; 5) se levanta e faz pose de passarela: um calçado cruzado na frente do outro, apoiado na ponta; 6) gira o calçado mostrando o salto de perfil e por trás e termina com passos lentos.",
  },
  pov_calcado: {
    nome: "POV do calçado",
    resumo: "Ela filma de cima o calçado no pé",
    guia:
      "Para sapato, sandália e salto: o ponto de vista é de quem está usando. Sentada de perna cruzada, ela filma de cima o calçado no pé, bem perto da câmera, e o dedo aponta os detalhes (salto, meia pata, tiras, fivela) enquanto a fala conta as medidas reais e como ele abraça e firma no pé; no fim, se levanta e filma de cima o calçado em pé. Rosto nunca aparece.",
    roteiro:
      "1) visão de cima: perna cruzada com o calçado perto da câmera, girando devagar; 2) o dedo aponta o salto e a altura dele; 3) o dedo passa pelas tiras e pela fivela; 4) os dois calçados lado a lado, um apoiado na ponta com o salto levantado; 5) ela se levanta e filma de cima, abrindo as pontas em V e cruzando um calçado na frente do outro; 6) passos lentos, um calçado cruzando na frente do outro, mostrando que firma ao andar.",
  },
} as const;

/** Estilo visual escolhido na tela: muda cenário, luz, cor, câmera e som do storyboard e dos prompts. */
export const ESTILOS = {
  ugc_caseiro: {
    nome: "UGC caseiro",
    resumo: "Feito no celular, casa de verdade",
    guia:
      "Parece gravado no celular por uma pessoa real: casa brasileira de verdade (cozinha, sala, quarto), luz natural de janela, cores fiéis, pequenas imperfeições naturais (objetos do dia a dia ao fundo, câmera na mão porém firme). Som ambiente da casa.",
  },
  clean_estudio: {
    nome: "Clean de estúdio",
    resumo: "Fundo liso, produto como herói",
    guia:
      "Fotografia de produto em estúdio: fundo liso e neutro (branco, bege ou cinza claro) ou numa cor que contraste com o produto, luz suave e difusa, sombras leves, superfície limpa, nada que distraia. Câmera estável em trilho. Som limpo, só o do produto.",
  },
  cinematografico: {
    nome: "Cinematográfico",
    resumo: "Luz de cinema e profundidade",
    guia:
      "Visual de comercial de cinema: luz recortada com contraste, fundo desfocado (profundidade de campo rasa), tons ricos, reflexos bonitos no produto, movimentos de câmera lentos e precisos. Sem mudar a cor real do produto. Som ambiente sutil e encorpado.",
  },
  aesthetic: {
    nome: "Aesthetic",
    resumo: "Tons claros, organizado, estilo Pinterest",
    guia:
      "Estética Pinterest: paleta clara (bege, off-white, madeira clara, verde de plantinhas), tudo organizado e harmônico, luz dourada de fim de tarde entrando pela janela, texturas de linho e cerâmica. Movimentos suaves. Som calmo e aconchegante.",
  },
  colorido: {
    nome: "Divertido e colorido",
    resumo: "Cores vivas e energia",
    guia:
      "Visual alegre e vibrante: fundo ou cenário em cores vivas que combinem com o produto (sem mudar a cor dele), luz forte e uniforme, objetos divertidos de apoio, ritmo de ação animado. Som ambiente alegre.",
  },
  asmr: {
    nome: "ASMR / satisfatório",
    resumo: "Closes, sons nítidos, câmera lenta",
    guia:
      "Satisfatório e ASMR: closes bem próximos (macro) das texturas e do mecanismo, movimentos lentos e precisos, sons nítidos do produto (clique, encaixe, zíper, tecido, água) em primeiro plano, fundo silencioso e desfocado.",
  },
} as const;

export type EstiloVisual = keyof typeof ESTILOS;
export const LISTA_ESTILOS = Object.keys(ESTILOS) as EstiloVisual[];

export type TipoVideo = keyof typeof TIPOS_VIDEO;
export const LISTA_TIPOS = Object.keys(TIPOS_VIDEO) as TipoVideo[];

/** Palavras que o filtro do YouTube Create recusa (também em frases negativas). */
export const PALAVRAS_PROIBIDAS = [
  // inglês
  "body", "skin", "legs", "leg", "feet", "foot", "waist", "hips", "chin", "neck", "shoulders", "shoulder",
  "arms", "chest", "breast", "bust", "thigh", "knee", "nude", "naked", "bare", "tight", "sensual", "sexy",
  "cleavage", "see-through", "transparent", "close-up of face", "face close-up",
  "toes", "barefoot", "ankles", "calves",
  // português
  "corpo", "pele", "pés", "pernas", "cintura", "quadril", "queixo", "pescoço", "ombros", "braços", "peito",
  "busto", "seio", "coxa", "joelho", "nude", "decote", "justo", "colado", "transparente",
];

export const LIMITE_PROMPT = 900;

/** Onde a usuária vai gerar o vídeo: muda o tamanho e o nível de detalhe dos prompts. */
export const DESTINOS = {
  youtube_create: {
    nome: "YouTube Create",
    resumo: "Prompt enxuto, até 900 caracteres",
    limite: LIMITE_PROMPT,
    guia: "YouTube Create: cada prompt tem NO MÁXIMO 900 caracteres contando espaços (mire em 750 a 850). Use a TRAVA CURTA e a NARRAÇÃO CURTA.",
  },
  google_flow: {
    nome: "Google Flow",
    resumo: "Prompt longo, detalhado quadro a quadro",
    limite: 3000,
    guia: "Google Flow: prompt longo e detalhado, de 1.500 a 2.800 caracteres (máximo 3.000).",
  },
} as const;

export const MINIMO_FLOW = 1500;
export type Destino = keyof typeof DESTINOS;
export const LISTA_DESTINOS = Object.keys(DESTINOS) as Destino[];
export const limiteDoDestino = (d?: string) => DESTINOS[d as Destino]?.limite ?? LIMITE_PROMPT;
export const LIMITE_FALA = 24;
export const FECHO_PROMPT =
  "No on-screen text, no captions, no logos. No music. Do not alter the product's characteristics.";

/** Trava e abertura da narração: a versão longa é do Google Flow; a curta cabe nos 900 do YouTube Create. */
export const TRAVA_LONGA =
  "9:16 vertical video, photorealistic. The <product> is EXACTLY the one in the reference image: same shape, proportions, size, color, material and details; do not redesign, add or remove anything. The image prevails over the text.";
export const TRAVA_CURTA =
  "9:16 vertical video, photorealistic. The <product> is EXACTLY the one in the reference image: same shape, color, material and details; change nothing.";
export const NARRACAO_LONGA =
  "Off-screen narration, Brazilian female voice, upbeat and natural, calm pace, every word fully spoken, ending before the last second:";
export const NARRACAO_CURTA = "Off-screen narration, Brazilian female voice, upbeat, every word fully spoken:";

export const INSTRUCOES_SISTEMA = `
Você é roteirista de vídeos curtos de afiliados da Shopee e do TikTok Shop no Brasil e especialista em prompts para geradores de vídeo por IA (Veo / YouTube Create / Google Flow, que recebem foto(s) de referência do produto + um prompt).

REGRA Nº 1 — FIDELIDADE AO PRODUTO (vale mais que todas)
- O produto do vídeo é EXATAMENTE o do anúncio: forma, proporção, tamanho, cor, material, quantidade de peças, detalhes e textos impressos.
- Use só o que está na foto enviada ou no texto do anúncio. O que não está confirmado não entra como fato; na dúvida, descreva menos e mande preservar a imagem de referência.
- Nunca invente função, medida, material, marca, logo ou benefício. Nada de promessa que o anúncio não faz nem urgência falsa.

FORMATO QUE VENDE (análise dos vídeos publicados)
- Ação no 1º segundo: mãos pegando, abrindo, ligando, encaixando ou usando o produto. Nunca cenário parado nem câmera passeando sozinha. (No tipo Provador no espelho, a modelo já aparece vestida no espelho com a mão no tecido.)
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
- A fala reserva usa outro gancho e outro convite; não repita a mesma frase.
- Evite palavras que a voz da IA corta ou troca: "esgote", "esgotar", "aproveite já".

STORYBOARD (primeiro você planeja, depois escreve os prompts a partir dele)
- 6 quadros que contam o vídeo do começo ao fim, seguindo o ROTEIRO DO TIPO e o ESTILO VISUAL pedidos.
- Vídeo de 12 a 15 s: os 6 quadros são momentos de UMA tomada contínua (a câmera se move, não corta). Moda e produtos que pedem demonstração: 20 s em 2 clipes de 10 s (quadros 1 a 3 no clipe 1, 4 a 6 no clipe 2).
- Cada quadro, em português e bem detalhado, diz: tempo (ex.: "0 a 2 s"), enquadramento (plano geral, médio, fechado, detalhe, e o ângulo), movimento de câmera, a ação exata das mãos e do produto (2 ou 3 frases: o que pega, como segura, o que acontece com o produto), cenário e objetos de apoio específicos, luz e cores, o trecho da fala que soa ali e o som. Escreva como diretora de cena: quem lê tem que conseguir filmar.
- Todos os campos do storyboard são escritos em PORTUGUÊS (só os prompts são em inglês).
- A narração é dividida em ordem pelos quadros, frase por frase (nunca corte uma frase no meio; normalmente 3 quadros têm fala e os outros ficam vazios), sem repetir: cada frase aparece em um quadro só, no momento em que combina com a imagem. Quadros sem fala ficam com o campo vazio. Juntando os trechos, sai a fala completa.
- O produto aparece igual em todos os quadros (mesma cor, forma e quantidade) e inteiro sempre que o quadro não for de detalhe.
- O estilo visual escolhido vale para todos os quadros e para os prompts; o tipo de vídeo define a história.
- Prompt da imagem do storyboard (em inglês, 900 a 1.500 caracteres), para colar no ChatGPT ou no app do Gemini junto com a foto do produto. Siga este molde:
  "Create ONE vertical storyboard image: a grid of 6 numbered panels (2 columns x 3 rows), thin white borders, panel numbers 1-6 in the top-left corner, no other text. Use the attached product photo as the exact reference: the <product> must look identical in every panel (same shape, color, material, details). Style: <estilo em uma frase>. Panel 1: <quadro 1 em uma frase com enquadramento e ação>. Panel 2: ... Panel 6: ... Same setting, lighting and hands in all panels, photorealistic."

PROMPTS DE VÍDEO (em inglês, escritos A PARTIR do storyboard)
- Um prompt por clipe: 1 prompt para 12 a 15 s; 2 prompts para 20 s (um por clipe de 10 s, cada um funcionando sozinho).
- O tamanho e o detalhe dependem do DESTINO DOS PROMPTS informado no pedido:
  • YouTube Create: NO MÁXIMO 900 caracteres contando espaços (mire em 750 a 850; passar de 900 é erro grave). O prompt é um RESUMO filmável do storyboard: agrupe os 6 quadros em 3 trechos de tempo, cada um com no máximo 12 palavras. Use a TRAVA CURTA e a NARRAÇÃO CURTA: junto com a fala e a frase final elas ocupam uns 450 caracteres; sobram uns 400 para o produto (até 150), o estilo (até 60) e os trechos. Corte adjetivos antes de passar de 850.
  • Google Flow: de 1.500 a 2.800 caracteres (nunca mais de 3.000). Aqui detalhe tudo: o produto com cor, material, acabamento, contagens e proporção; o cenário com superfície, objetos de apoio e fundo; a luz (direção, temperatura, sombras); a câmera (lente aproximada, altura, ângulo, velocidade do movimento); os 6 quadros um a um, cada um com o seu tempo, a ação exata das mãos e do produto e o que muda no enquadramento; o som (ambiente e efeitos do produto, sem música); a narração; e o que NÃO pode acontecer (o produto mudar de forma ou cor, aparecer texto, cortes). Ainda é UMA tomada contínua, com UM único movimento de câmera do começo ao fim (descreva como ele evolui, sem trocar de movimento a cada trecho).
- Ordem (nos dois destinos): (1) trava. Google Flow: "${TRAVA_LONGA}" YouTube Create (TRAVA CURTA): "${TRAVA_CURTA}" (2) o produto numa frase densa começando com "Product: ": cor com o que ela NÃO é, contagens em MAIÚSCULAS ("EXACTLY 3 compartments"), material visível. (3) estilo, cenário e luz do storyboard numa frase curta. (4) a tomada seguindo os quadros em ordem, com tempos ("0-3s: ...; 3-7s: ..."), com UM movimento de câmera contínuo (no Flow, um trecho por quadro, com detalhes). (5) a narração. Google Flow: ${NARRACAO_LONGA} "<fala em português>". YouTube Create (NARRAÇÃO CURTA): ${NARRACAO_CURTA} "<fala em português>". (Para produto masculino, male voice.) (6) termina EXATAMENTE com: "${FECHO_PROMPT}"
- Títulos, storyboard, fala e legenda em português com acentuação correta (crianças, não "criancas"); só as hashtags ficam sem acento.
- A fala tem de 14 a 24 palavras (cabe em 12 a 15 s sem a voz cortar), palavras fáceis de pronunciar, sem números com unidade, sem siglas e sem estrangeirismos. No vídeo de 20 s, cada clipe tem a sua fala de até 18 palavras.
- VOCABULÁRIO PROIBIDO nos prompts em inglês (o gerador recusa, mesmo em frase negativa): corpo e partes do corpo (body, skin, legs, feet, waist, hips, chin, neck, shoulders, arms, chest), nude (use "light beige"), tight, bare, sensual, transparent (use "clear"), close-up de rosto. Pessoa só como "a model", descrita de forma neutra. Mãos podem.
- Descreva o produto em inglês dentro do prompt (não copie o nome do anúncio em português); só a fala fica em português.

REFINAMENTO
- Quando vier um PEDIDO DE AJUSTE com a versão anterior, mude o que foi pedido e mantenha o resto que não conflita. Refaça os prompts a partir do storyboard ajustado. As regras acima continuam valendo (se o pedido conflitar com a fidelidade ao produto ou com o vocabulário proibido, siga a regra e explique em "observacoes").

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
  /** especificações e variações do anúncio (vindas da extensão) */
  detalhes?: string | null;
  loja?: string | null;
  nicho?: string | null;
  vendas?: number | null;
  avaliacao?: number | null;
  fonte?: string | null;
};

export type PacoteAnterior = { resultado: ResultadoEstudio; pedido: string };

/** Sapato, sandália, tênis…: pede a cena do expositor (o filtro recusa pés e pernas, então o calçado brilha sozinho). */
export const ehCalcado = (p: Pick<DadosProduto, "titulo" | "nicho">) =>
  !/\b(organizador|sapateira|prateleira|palmilhas?|cadar[cç]os?|meias?|limpador|protetor|capa)\b/i.test(p.titulo) &&
  /\b(sand[aá]lias?|sapat(o|os|ilha|ilhas)|scarpins?|t[eê]nis|botas?|botinhas?|coturnos?|chinel(o|os)|tamancos?|rasteirinhas?|rasteiras?|papetes?|mocassi[mn]s?|mules?|cal[cç]ados?|salto alto|peep ?toe|slides?|crocs|anabela)\b/i.test(
    p.titulo,
  );

export const CENA_CALCADO = [
  "IDEIA DE CENA PARA CALÇADO (use como cena principal ou como o momento final, a menos que a usuária peça outra coisa):",
  "- O calçado fica LEVANTADO por um suporte de acrílico cristal quase invisível (clear acrylic shoe stand), preso por dentro, com o salto no alto e o bico inclinado para baixo, quase tocando a base, como se flutuasse.",
  "- O suporte fica em cima de um expositor giratório redondo e espelhado (round mirrored rotating turntable), que gira devagar e mostra o calçado por todos os lados; o espelho reflete a sola e o brilho dos detalhes.",
  "- Pode começar com mãos colocando o calçado no suporte e depois soltar; o giro do expositor faz a revelação (a câmera fica quase parada, com um slow push-in leve).",
  "- No prompt de vídeo (inglês), mesmo no resumido, mantenha esta cena com estas palavras: \"held up at the heel by a clear acrylic stand, toe tilted down as if floating, on a round mirrored turntable slowly rotating, reflections on the mirror\". Nesta cena o calçado aparece sozinho, sem ninguém usando (os tipos Calçando no close e POV do calçado são os que mostram o calçado no pé).",
].join("\n");

/** Roupa de vestir (para a sugestão indicar o provador no espelho). Peça íntima e roupa infantil ficam de fora. */
export const ehRoupa = (p: Pick<DadosProduto, "titulo" | "nicho">) => {
  // \b não funciona com palavra que termina em letra acentuada ("sutiã", "maiô"): usa limites por letra
  const palavra = (lista: string) => new RegExp(`(?<!\\p{L})(${lista})(?!\\p{L})`, "iu");
  return (
    !palavra("lingerie|suti[aã]s?|calcinhas?|cuecas?|biqu[ií]nis?|mai[oô]s?|meias?|cabides?|organizador|capa|infantil|beb[eê]s?|menin[ao]s?|kids").test(p.titulo) &&
    palavra(
      "conjunt(?:o|os|inho|inhos)|vestid(?:o|os|inho)|blus(?:a|as|inha|inhas)|camis(?:a|as|eta|etas)|cropped|saias?|shorts?|bermudas?|cal[cç]as?|macac(?:ão|ões|ãozinho|aquinho)|jaquetas?|casacos?|moletons?|blazers?|kimonos?|quimonos?|regatas?|leggings?|pijamas?|tops?|alfaiataria|tricô|tricot",
    ).test(p.titulo)
  );
};

export const CENA_PROVADOR = [
  "REGRAS DO PROVADOR NO ESPELHO (neste tipo, valem mais que as regras gerais de mãos):",
  "- É o único tipo em que a pessoa aparece: uma modelo adulta vestindo EXATAMENTE a peça do anúncio (mesma cor, estampa, modelagem, comprimento e peças), num quarto ou closet com espelho grande de chão. O vídeo mostra o REFLEXO no espelho: ela segura o celular na frente do rosto, filmando, e o rosto nunca aparece. Peça masculina: modelo masculino e voz masculina.",
  "- A ação do 1º segundo é ela já vestida no espelho com a mão livre no tecido. A mão mostra textura, caimento, costuras e os detalhes da ficha; a peça nunca fica escondida pela mão ou pelo celular.",
  "- Pose natural e discreta, como quem mostra o look para as amigas; nada de pose sensual. Movimentos lentos (vira de lado devagar, sem giro rápido). A câmera é o celular dela: o enquadramento acompanha o reflexo, quase parado.",
  "- Moda pede 20 s em 2 clipes de 10 s: descreva a modelo, o celular e o cenário do MESMO jeito nos 2 prompts (cor e comprimento do cabelo, unhas, cor da capinha, cômodo, luz) para nada mudar entre os clipes.",
  "- No prompt em inglês, logo depois da frase do produto, use estas palavras: \"Mirror selfie video: a model wearing the <peça> at a full-length mirror, phone hiding her face; we see her reflection.\" e, para a mão, \"her free hand smooths the fabric\". Nunca nomeie partes do corpo, nem dentro de palavras compostas (nada de waistband, neckline, shoulder strap: use elastic band, collar, straps). Use \"fitted\" em vez de tight.",
  "- No prompt da imagem do storyboard, troque \"Same setting, lighting and hands\" por \"Same model, outfit, mirror and lighting\".",
  "- Fala: abre com o gancho de quem mostra o look (\"Gente, olha esse conjuntinho maravilhoso…\", trocando pelo nome da peça), cita 1 ou 2 qualidades reais do anúncio (tecido, conforto, caimento) e fecha com o convite. Só cite o nome da loja se ele for curto e fácil de falar.",
  "- Lingerie, biquíni, maiô e roupa infantil: não use modelo (o gerador recusa); mostre a peça num cabide em frente ao espelho, com a mão passando no tecido.",
].join("\n");

export const ehTipoCalcadoNoPe = (tipo: TipoVideo) => tipo === "calcando_close" || tipo === "pov_calcado";

export const cenaCalcadoNoPe = (tipo: TipoVideo) =>
  [
    "REGRAS DO CALÇADO NO PÉ (neste tipo, valem mais que as regras gerais de mãos e que a ideia do expositor):",
    "- Aparece a mulher usando o calçado, mas o quadro fica SÓ na parte de baixo: o calçado, o chão e a barra de uma calça jeans comprida (ou de outra calça que contraste com o calçado). Rosto e o resto da pessoa nunca aparecem. Unhas feitas, discretas. O calçado é SEMPRE igual ao anúncio (cor, salto, tiras, fivela, meia pata ou plataforma).",
    "- Cenário de casa de verdade: tapete de sisal ou bege, sofá claro ao fundo, luz natural quente de janela.",
    tipo === "calcando_close"
      ? "- Câmera PARADA no chão, de frente e um pouco de lado (no máximo um push-in bem leve). Clipe 1: sentada na beira do sofá, ela calça e fecha a fivela enquanto a fala apresenta o calçado. Clipe 2: termina de ajustar, se levanta devagar e fica em pé, virando um pouco de lado para mostrar o salto."
      : "- Câmera na mão dela, olhando de cima para baixo (ponto de vista de quem usa), bem perto do calçado. Clipe 1: sentada de perna cruzada, gira o calçado devagar para a câmera e o dedo aponta salto, meia pata, tiras e fivela enquanto a fala apresenta. Clipe 2: ela se levanta e filma de cima o calçado em pé, dando um passo devagar.",
    "- POSES (o calçado nunca fica parado; a IA tende a congelar a modelo): troque de pose a cada 2 ou 3 s, sempre devagar e com elegância, uma pose diferente por trecho de tempo. Sentada: (a) um calçado cruzado sobre o outro, o da frente apoiado só na ponta — \"sandals crossed, front one on its tip\"; (b) um apoiado na ponta com o salto levantado do chão e o outro inteiro no chão — \"one sandal on its tip, heel lifted\"; (c) gira o calçado de um lado para o outro mostrando o salto e a lateral — \"sandal turns side to side, heel in profile\"; (d) balança de leve e encosta o salto no chão — \"sandal sways, taps its heel\". Em pé: (e) pose de passarela, um cruzado na frente do outro apoiado na ponta — \"standing, one sandal crossed in front on its tip\"; (f) um vai para o lado e vira, mostrando o salto de perfil — \"one sandal steps aside, heel in profile\"; (g) gira para mostrar o salto por trás — \"sandal pivots, back of the heel\"; (h) levanta o salto do chão e apoia de novo — \"sandal lifts its heel, sets it down\"; (i) os dois juntos e as pontas abrem em V — \"sandals together, tips open into a V\"; (j) passos lentos cruzando um na frente do outro — \"slow catwalk steps, sandals crossing\". Troque \"sandal\" pelo nome curto do calçado em inglês. No storyboard, cada quadro tem a sua pose; nos prompts, cada trecho de tempo é SÓ a frase curta da pose (ex.: \"0-3s: sandals crossed, front one on its tip; 3-6s: sandal turns side to side, heel in profile; 6-10s: sandal sways, taps its heel\"), sem adjetivos, para caber no limite.",
    "- Vídeo de 20 s em 2 clipes de 10 s, cada clipe com a sua fala de 12 a 18 palavras, frases inteiras (nunca corte uma frase entre os clipes). Clipe 1: gancho + medidas reais. Clipe 2: como fica no pé (encaixe, firmeza, o fecho) + convite com urgência sutil. Os tempos de cada prompt começam em 0 (0-3s, 3-7s, 7-10s). Descreva a calça, o tapete, o sofá e a luz do MESMO jeito nos 2 prompts, para nada mudar entre os clipes.",
    `- No prompt em inglês, NUNCA escreva feet, foot, legs, toes, ankles, barefoot nem palavras compostas com elas (wide-leg): o calçado aparece sendo usado sem nomear o corpo (\"worn\", \"puts on\", \"fastens the buckle\", \"stands up\"). As partes do calçado podem (heel, platform, straps, buckle, ankle strap). Logo depois da frase do produto, use estas palavras: \"${CENAS_EN[tipo]!.frase("<calçado>")}\"`,
    "- FALA (o jeito das vendedoras de calçado, com gancho que prende): abre com o nome do modelo, \"Gente, olha essa sandália!\" ou \"Pra quem ama um salto alto…\" (\"voltou pro estoque\" ou \"sucesso por aqui\" só se o anúncio tiver muitas vendas). Depois as MEDIDAS reais do anúncio ditas por extenso (\"catorze de salto e cinco e meio de meia pata\"), só se estiverem no anúncio, nunca invente. E como fica no pé: encaixe perfeito, abraça o pé, firma no pé, calça super bem, o fecho segura a frente (escolha o que combina com o modelo; conforto só se o anúncio disser). Fecha com urgência sutil: \"Sejam rápidas, porque salto bonito não para no estoque!\", \"Corre pra garantir a sua!\". Diga \"pé\" no singular (nunca \"pés\" nem \"pernas\") e não diga a numeração que você usa.",
  ].join("\n");

/** A frase que põe a modelo em cena no provador; sem ela o gerador pode mostrar a roupa sozinha. */
export const fraseProvador = (peca: string) =>
  `Mirror selfie video: a model wearing the ${peca} at a full-length mirror, phone hiding her face; we see her reflection.`;

/** Frases em inglês que põem a pessoa em cena em cada tipo (sem elas o gerador mostra o produto sozinho). */
const CENAS_EN: Partial<Record<TipoVideo, { tem: RegExp; frase: (nome: string) => string }>> = {
  provador_espelho: { tem: /\ba model (wearing|in the)\b/i, frase: fraseProvador },
  calcando_close: {
    tem: /floor-level close-up[^.]{0,40}\bwoman\b/i,
    frase: (nome) =>
      `Static floor-level close-up: a woman in long jeans wears the ${nome}, shifting poses slowly; only ${nome} and jean hems in frame, no face.`,
  },
  pov_calcado: {
    tem: /POV shot looking down[^.]{0,60}\bwoman\b/i,
    frase: (nome) =>
      `POV shot looking down: a woman in long jeans wears the ${nome} near the camera, shifting poses slowly; only ${nome} and jean hems in frame, no face.`,
  },
};

/** Garante a frase da cena do tipo logo depois da frase do produto (ou da trava). */
export function garantirCenaDoTipo(prompt: string, tipo: TipoVideo): string {
  const cena = CENAS_EN[tipo];
  if (!cena || cena.tem.test(prompt)) return prompt;
  // nome curto ("women's low block-heel sandal" vira "sandal"): a frase aparece duas vezes e o espaço é pouco
  const completo = prompt.match(/The (.{3,60}?) (?:is|are) EXACTLY/)?.[1];
  const nome = completo?.split(/\s+/).pop()?.replace(/[^\p{L}-]/gu, "") || (tipo === "provador_espelho" ? "outfit" : "shoes");
  const depoisDe = (re: RegExp) => {
    const i = prompt.search(re);
    if (i < 0) return -1;
    const fim = prompt.slice(i).search(/\.(\s|$)/);
    return fim < 0 ? -1 : i + fim + 1;
  };
  let onde = depoisDe(/\bProduct:/);
  if (onde < 0) onde = depoisDe(/(change nothing\.|The image prevails over the text\.)/);
  if (onde < 0) return prompt;
  return `${prompt.slice(0, onde)} ${cena.frase(nome)} ${prompt.slice(onde).trim()}`.replace(/\s+/g, " ");
}

/** Termos de roupa que carregam parte do corpo dentro da palavra: troca por equivalentes sem ela. */
export function suavizarTermosDeRoupa(texto: string): string {
  return texto
    .replace(/\bhigh[- ]waist(ed)?\b/gi, "high-rise")
    .replace(/\b(mid|low)[- ]waist(ed)?\b/gi, "$1-rise")
    .replace(/\bwaistbands?\b/gi, "elastic band")
    .replace(/\bnecklines?\b/gi, "collar")
    .replace(/\boff[- ]the[- ]shoulders?\b/gi, "bardot-style")
    .replace(/\bone[- ]shoulder\b/gi, "asymmetric")
    .replace(/\bshoulder[- ]straps?\b/gi, "straps")
    .replace(/\bbodycon\b/gi, "fitted")
    .replace(/\bskin[- ]tight\b/gi, "fitted")
    .replace(/\bwide[- ]leg(ged)?\b/gi, "wide")
    .replace(/\bbare[- ]?foot(ed)?\b/gi, "");
}

export function montarPedido(
  p: DadosProduto,
  tipo: TipoVideo,
  estilo: EstiloVisual,
  destino: Destino,
  observacao?: string,
  anterior?: PacoteAnterior,
  visual?: { ficha?: { texto: string; frase_en: string }; fotos?: number; referencias?: number },
): string {
  const t = TIPOS_VIDEO[tipo];
  const e = ESTILOS[estilo];
  const linhas = [
    `TIPO DE VÍDEO: ${t.nome} — ${t.guia}`,
    `ROTEIRO DO TIPO (os 6 quadros): ${t.roteiro}`,
    `ESTILO VISUAL: ${e.nome} — ${e.guia}`,
    `DESTINO DOS PROMPTS: ${DESTINOS[destino].guia}`,
    "",
    visual?.fotos
      ? `PRODUTO (as ${visual.fotos} fotos anexadas são do anúncio real; a PRIMEIRA é a versão principal e é a referência visual):`
      : "PRODUTO (dados do anúncio; sem foto, descreva o produto com cuidado e só pelo que está escrito):",
    `- Nome: ${p.titulo}`,
    p.loja ? `- Loja: ${p.loja}` : null,
    p.nicho ? `- Categoria: ${p.nicho}` : null,
    p.vendas ? `- Vendidos (prova social real): ${p.vendas}` : null,
    p.avaliacao ? `- Nota (prova social real): ${p.avaliacao}` : null,
    p.descricao ? `- Descrição do anúncio: ${p.descricao.slice(0, 3000)}` : null,
    p.detalhes ? `- Detalhes do anúncio:\n${p.detalhes.slice(0, 3000)}` : null,
    ...(visual?.ficha
      ? [
          "",
          "FICHA VISUAL (lida das fotos reais e conferida pela usuária; é a verdade sobre a aparência do produto):",
          visual.ficha.texto.slice(0, 4000),
          `FRASE DO PRODUTO EM INGLÊS: ${visual.ficha.frase_en.slice(0, 600)}`,
          destino === "google_flow"
            ? "Na trava (item 1), chame o produto só pelo nome curto em inglês. Logo depois da trava, escreva a frase acima LITERALMENTE, inteira, como frase própria começando com \"Product: \" (item 2). Use a frase inteira também no prompt da imagem do storyboard."
            : "Na trava (item 1), chame o produto só pelo nome curto em inglês. O item (2) dos prompts de vídeo é OBRIGATÓRIO: uma frase própria começando com \"Product: \", com essa frase resumida (até 170 caracteres), sem perder a cor (com o que ela não é), as contagens em MAIÚSCULAS e os 2 detalhes mais marcantes. No prompt da imagem do storyboard, use a frase inteira.",
          "FIDELIDADE: no storyboard e nos prompts, o produto tem EXATAMENTE as cores, o formato, as peças, as contagens e os detalhes da ficha e da primeira foto. Não acrescente estampas, logos, acessórios, peças ou cores que não aparecem; não troque a cor por uma variação. Nas ações, mostre os detalhes da ficha (ex.: a fivela, a textura do tecido) em vez de qualidades genéricas.",
        ]
      : []),
    tipo === "provador_espelho"
      ? `\n${CENA_PROVADOR}`
      : ehTipoCalcadoNoPe(tipo)
        ? `\n${cenaCalcadoNoPe(tipo)}`
        : ehCalcado(p)
          ? `\n${CENA_CALCADO}`
          : null,
    visual?.referencias
      ? `\nIMAGENS DE REFERÊNCIA DA USUÁRIA (${visual.referencias}, marcadas como "Referência da usuária"): copie delas a ideia de cena, pose, suporte, enquadramento, cenário ou luz, conforme o pedido. Elas NÃO são o produto: o produto continua EXATAMENTE o das fotos do anúncio e da ficha (nunca copie cor, formato ou detalhes do objeto que aparece na referência). Descreva a ideia em palavras nos prompts; o gerador de vídeo não vai receber essas imagens.`
      : null,
    observacao ? `\nPEDIDO EXTRA DA USUÁRIA: ${observacao.slice(0, 500)}` : null,
  ];
  if (anterior) {
    const { legenda, hashtags, storyboard, prompts_video, fala, fala_reserva, texto_tela } = anterior.resultado;
    linhas.push(
      "",
      "VERSÃO ANTERIOR (ajuste esta):",
      JSON.stringify({ storyboard, fala, fala_reserva, texto_tela, prompts_video, legenda, hashtags }),
      "",
      `PEDIDO DE AJUSTE DA USUÁRIA: ${anterior.pedido.slice(0, 1000)}`,
      "",
      "Devolva o pacote inteiro ajustado, seguindo todas as regras.",
    );
  } else {
    linhas.push("", "Monte primeiro o storyboard e depois escreva os prompts a partir dele, seguindo todas as regras.");
  }
  return linhas.filter((l) => l !== null).join("\n");
}

const quadro = {
  type: "object",
  properties: {
    numero: { type: "integer" },
    clipe: { type: "integer", description: "1, ou 2 no vídeo de 20 s" },
    tempo: { type: "string", description: "EM PORTUGUÊS. Ex.: '0 a 2 s'" },
    enquadramento: { type: "string", description: "EM PORTUGUÊS. Plano geral, médio, fechado ou detalhe, e o ângulo" },
    camera: { type: "string", description: "EM PORTUGUÊS. Movimento de câmera neste trecho" },
    acao: { type: "string", description: "EM PORTUGUÊS. O que as mãos e o produto fazem, com detalhes" },
    cenario: { type: "string", description: "EM PORTUGUÊS. Ambiente, superfície e objetos de apoio" },
    luz_cor: { type: "string", description: "EM PORTUGUÊS. Luz e paleta de cores" },
    fala: { type: "string", description: "EM PORTUGUÊS. Trecho da narração que soa neste quadro (pode ser vazio)" },
    som: { type: "string", description: "EM PORTUGUÊS. Som ambiente ou do produto" },
  },
  required: ["numero", "clipe", "tempo", "enquadramento", "camera", "acao", "cenario", "luz_cor", "fala", "som"],
};

const promptVideo = {
  type: "object",
  properties: {
    clipe: { type: "integer" },
    duracao: { type: "string", description: "Ex.: '12 a 15 s' ou '10 s'" },
    prompt: { type: "string", description: "Prompt em inglês feito a partir dos quadros, no tamanho pedido para o destino" },
    conferir: { type: "array", items: { type: "string" }, description: "3 a 5 itens para conferir no vídeo gerado, em português" },
  },
  required: ["clipe", "duracao", "prompt", "conferir"],
};

// a ordem das propriedades importa: o modelo escreve o storyboard antes dos prompts
export const ESQUEMA_RESULTADO = {
  type: "object",
  properties: {
    titulo: { type: "string", description: "Nome curto da ideia, em português" },
    conceito: { type: "string", description: "A ideia do vídeo em 1 ou 2 frases" },
    texto_tela: { type: "string", description: "Gancho de 2 a 5 palavras para pôr no topo do vídeo no editor" },
    fala: {
      type: "string",
      description:
        "Narração completa: gancho de achado + produto + convite sutil. De 14 a 24 palavras no vídeo de uma tomada; no de 2 clipes, as duas falas juntas (cada uma com até 18 palavras)",
    },
    fala_reserva: { type: "string", description: "Fala reserva de até 16 palavras, com outro gancho" },
    storyboard: { type: "array", items: quadro, minItems: 6, maxItems: 6 },
    prompt_storyboard_imagem: { type: "string", description: "Prompt em inglês para gerar a imagem do storyboard (grade 2x3)" },
    prompts_video: { type: "array", items: promptVideo, minItems: 1, maxItems: 2 },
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
    observacoes: {
      type: "string",
      description: "Normalmente vazio. Só para avisar a usuária quando algo que ela pediu não pôde ser seguido por causa das regras. Não comente ajustes técnicos (contagem de palavras, caracteres).",
    },
  },
  required: [
    "titulo", "conceito", "texto_tela", "fala", "fala_reserva", "storyboard", "prompt_storyboard_imagem",
    "prompts_video", "legenda", "hashtags", "observacoes",
  ],
};

export type Quadro = {
  numero: number;
  clipe: number;
  tempo: string;
  enquadramento: string;
  camera: string;
  acao: string;
  cenario: string;
  luz_cor: string;
  fala: string;
  som: string;
};

export type ResultadoEstudio = {
  titulo: string;
  conceito: string;
  texto_tela: string;
  fala: string;
  fala_reserva: string;
  storyboard: Quadro[];
  prompt_storyboard_imagem: string;
  prompts_video: { clipe: number; duracao: string; prompt: string; conferir: string[] }[];
  legenda: string;
  hashtags: { principais: string[]; nicho: string[]; descoberta: string[]; estrategia: string };
  observacoes: string;
};

/** Storyboard em texto, para copiar e colar (ChatGPT, bloco de notas, editor). */
export function storyboardEmTexto(r: ResultadoEstudio): string {
  return [
    `${r.titulo}: ${r.conceito}`,
    `Texto na tela: ${r.texto_tela}`,
    `Narração: ${r.fala}`,
    "",
    ...r.storyboard.map((q) =>
      [
        `QUADRO ${q.numero} (${q.tempo}${r.prompts_video.length > 1 ? `, clipe ${q.clipe}` : ""})`,
        `Enquadramento: ${q.enquadramento}`,
        `Câmera: ${q.camera}`,
        `Ação: ${q.acao}`,
        `Cenário: ${q.cenario}`,
        `Luz e cor: ${q.luz_cor}`,
        q.fala ? `Fala: "${q.fala}"` : null,
        `Som: ${q.som}`,
        "",
      ]
        .filter((l) => l !== null)
        .join("\n"),
    ),
  ].join("\n");
}

const contarPalavras = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;

function falaDoPrompt(prompt: string): string | null {
  const m = prompt.match(/"([^"]{3,})"[^"]*$/) ?? prompt.match(/“([^”]{3,})”/);
  return m ? m[1] : null;
}

/**
 * Garante que o prompt caiba no limite sem perder a trava, a fala nem a frase final:
 * 1) troca a trava e a abertura da narração pelas versões curtas;
 * 2) tira frases do meio que não são o produto nem a tomada (as de estilo e cenário, das últimas para as primeiras);
 * 3) se ainda passar, encurta a tomada no fim de um trecho de tempo (ou de uma palavra).
 */
export function encaixarPrompt(prompt: string, limite: number): string {
  let p = prompt.replace(/\s+/g, " ").trim();
  if (p.length <= limite) return p;
  p = p
    .replace(
      /(The .+?) (is|are) EXACTLY the (one|ones) in the reference image: same shape, proportions, size, color, material and details; do not redesign, add or remove anything\. The image prevails over the text\./,
      (_, nome, verbo, um) => `${nome} ${verbo} EXACTLY the ${um} in the reference image: same shape, color, material and details; change nothing.`,
    )
    .replace(/(Off-screen narration, Brazilian (?:female|male) voice)[^:"“]*:/, "$1, upbeat, every word fully spoken:");
  if (p.length <= limite) return p;

  // separa: começo (até o fim da trava), meio, narração + fecho
  const iTrava = p.search(/(change nothing\.|The image prevails over the text\.)/);
  const fimTrava = iTrava < 0 ? 0 : p.indexOf(".", iTrava) + 1;
  let iNarracao = p.search(/Off-screen narration/);
  if (iNarracao < 0) iNarracao = p.lastIndexOf(FECHO_PROMPT);
  if (iNarracao <= fimTrava) return p.slice(0, limite);
  const inicio = p.slice(0, fimTrava).trim();
  const fim = p.slice(iNarracao).trim();
  const frases = p.slice(fimTrava, iNarracao).trim().match(/(?:[^.]|\.(?!\s|$))+(?:\.(?=\s|$)|$)/g)?.map((f) => f.trim()).filter(Boolean) ?? [];
  const montar = () => [inicio, ...frases, fim].join(" ");
  const ehTomada = (f: string) => /\d+\s*-\s*\d+\s*s\b|\d+s:/.test(f);
  // a cena obrigatória (modelo no espelho, calçado no expositor) nunca sai
  const ehCena = (f: string) => /\b(mirror selfie|a model wearing|held up at the heel|floor-level close-up|POV shot looking down)\b/i.test(f);
  // tira estilo e cenário primeiro, a câmera depois (nunca a 1ª frase, que é o produto, nem a tomada)
  const ehCamera = (f: string) => /\b(shot|camera|push-in|pull-out|slider|dolly|arc)\b/i.test(f);
  for (const tirar of [(f: string) => !ehTomada(f) && !ehCamera(f) && !ehCena(f), (f: string) => !ehTomada(f) && !ehCena(f)]) {
    for (let i = frases.length - 1; i > 0 && montar().length > limite; i--) {
      if (tirar(frases[i])) frases.splice(i, 1);
    }
  }
  if (montar().length <= limite) return montar();
  // a tomada veio em várias frases ("0-4s: …. 4-7s: …."): tira as últimas, ficando com duas
  const tirarTomadas = (minimo: number) => {
    for (let i = frases.length - 1; i > 0 && montar().length > limite; i--) {
      if (ehTomada(frases[i]) && !ehCena(frases[i]) && frases.filter(ehTomada).length > minimo) frases.splice(i, 1);
    }
  };
  tirarTomadas(2);
  if (montar().length <= limite) return montar();
  // a frase do produto passa de 170: corta no fim de uma parte dela
  if (/^Product:/.test(frases[0] ?? "") && frases[0].length > 160) {
    frases[0] = enxugarFrase(frases[0], Math.max(160, frases[0].length - (montar().length - limite)));
    if (montar().length <= limite) return montar();
  }
  tirarTomadas(1);
  if (montar().length <= limite) return montar();
  // encurta a tomada: fica com os primeiros trechos inteiros que couberem
  const iTomada = frases.findIndex(ehTomada);
  const alvo = iTomada >= 0 ? iTomada : frases.length - 1;
  const sobra = limite - (montar().length - frases[alvo].length);
  const trechos = frases[alvo].split(/;\s*/);
  let curto = "";
  for (const t of trechos) {
    const proximo = curto ? `${curto}; ${t}` : t;
    if (proximo.replace(/\.?$/, ".").length > sobra) break;
    curto = proximo;
  }
  if (!curto) curto = frases[alvo].slice(0, Math.max(0, sobra - 1)).replace(/\s+\S*$/, "");
  frases[alvo] = curto.replace(/[\s.;,]*$/, ".");
  const final = montar();
  return final.length <= limite ? final : `${inicio} ${frases[0] ?? ""}`.slice(0, limite - fim.length - 1).replace(/\s+\S*$/, "") + " " + fim;
}

/**
 * Encurta a frase do produto tirando primeiro os detalhes ("with gathered side details",
 * "featuring a front slit"), das últimos para os primeiros, sem tirar contagens nem as peças
 * ("ONE top and ONE skirt" continua inteiro).
 */
function enxugarFrase(frase: string, max: number): string {
  let curta = frase.trim().replace(/\s+/g, " ");
  const detalhes = [...curta.matchAll(/\s(?:with|featuring)\s.*?(?=\s(?:and|plus)\s(?:ONE|TWO|THREE|FOUR|FIVE|SIX|EXACTLY|\d)\b|[,.;]|$)/g)];
  for (const m of detalhes.reverse()) {
    if (curta.length <= max) break;
    if (/\b(EXACTLY|ONE|TWO|THREE|FOUR|FIVE|SIX|\d+)\b|\bnot\b/.test(m[0])) continue;
    curta = curta.slice(0, m.index) + curta.slice(m.index! + m[0].length);
  }
  return cortarFrase(curta, max);
}

/** Corta uma frase no fim de uma parte dela (vírgula) ou de uma palavra, terminando com ponto. */
function cortarFrase(frase: string, max: number): string {
  let curta = frase.trim().replace(/\s+/g, " ");
  if (curta.length > max) {
    // corta no fim de uma parte da frase (vírgula), para não sobrar "and front straps fully"
    const pedaco = curta.slice(0, max);
    const virgula = pedaco.lastIndexOf(",");
    const juncao = Math.max(pedaco.lastIndexOf(" and "), pedaco.lastIndexOf(" with "));
    const corte = Math.max(virgula, juncao);
    // só usa a vírgula ou o "and" se não jogar fora muita coisa; senão corta no fim de uma palavra
    curta = corte >= Math.max(100, max - 60) ? pedaco.slice(0, corte) : pedaco.replace(/[\s,;:]+\S*$/, "");
  }
  return curta.replace(/[\s.,;:]*$/, ".");
}

/** Cada clipe é gerado sozinho: os tempos do prompt começam em 0 ("10-13s" no clipe 2 vira "0-3s"). */
export function zerarTempos(prompt: string): string {
  const tempo = /\b(\d{1,2})\s*-\s*(\d{1,2})\s*s\b/g;
  const primeiro = tempo.exec(prompt);
  const inicio = primeiro ? Number(primeiro[1]) : 0;
  if (!inicio) return prompt;
  return prompt.replace(tempo, (todo, a: string, b: string) =>
    Number(a) >= inicio ? `${Number(a) - inicio}-${Number(b) - inicio}s` : todo,
  );
}

/**
 * O prompt precisa da frase do produto ("Product: …") logo depois da trava. Se a IA pulou,
 * o app põe a frase da ficha visual (cortada no fim de uma palavra para caber no limite).
 */
export function garantirFraseDoProduto(prompt: string, frase: string | undefined, limite: number): string {
  if (!frase?.trim() || /\bProduct:/.test(prompt)) return prompt;
  const fimTrava = (() => {
    const i = prompt.search(/(change nothing\.|The image prevails over the text\.)/);
    return i < 0 ? -1 : prompt.indexOf(".", i) + 1;
  })();
  if (fimTrava <= 0) return prompt;
  const curta = enxugarFrase(frase, Math.max(170, limite - prompt.length - 10));
  return `${prompt.slice(0, fimTrava)} Product: ${curta} ${prompt.slice(fimTrava).trim()}`;
}

/** Confere as regras que dá para medir. Devolve a lista de problemas (vazia = tudo certo). */
/** A frase do produto está no prompt? (compara sem maiúsculas, espaços e pontuação) */
export function temFraseDoProduto(prompt: string, frase: string): boolean {
  const limpar = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const alvo = limpar(frase).split(" ").slice(0, 12).join(" ");
  return !alvo || limpar(prompt).includes(alvo);
}

export function conferirResultado(r: ResultadoEstudio, destino: Destino = "youtube_create", fraseProduto?: string): string[] {
  const limite = DESTINOS[destino].limite;
  const problemas: string[] = [];
  const proibidas = (texto: string) => {
    const minusculo = texto.toLowerCase();
    return PALAVRAS_PROIBIDAS.filter((w) => new RegExp(`(^|[^\\p{L}])${w}([^\\p{L}]|$)`, "u").test(minusculo));
  };
  const varios = r.prompts_video.length > 1;
  r.prompts_video.forEach((p, i) => {
    const n = varios ? ` do clipe ${i + 1}` : "";
    if (p.prompt.length > limite) problemas.push(`O prompt${n} tem ${p.prompt.length} caracteres (máximo ${limite}).`);
    if (destino === "google_flow" && fraseProduto && !temFraseDoProduto(p.prompt, fraseProduto)) {
      problemas.push(`O prompt${n} não trouxe a frase do produto da ficha visual.`);
    }
    if (destino === "google_flow" && p.prompt.length < MINIMO_FLOW) {
      problemas.push(`O prompt${n} está curto para o Google Flow (${p.prompt.length} caracteres; o certo é de 1.500 a 2.800).`);
    }
    const achadas = proibidas(p.prompt);
    if (achadas.length) problemas.push(`O prompt${n} usa palavras proibidas: ${achadas.join(", ")}.`);
    if (!p.prompt.trim().endsWith(FECHO_PROMPT)) problemas.push(`O prompt${n} não termina com a frase obrigatória.`);
    const fala = falaDoPrompt(p.prompt.replace(FECHO_PROMPT, ""));
    if (fala && contarPalavras(fala) > LIMITE_FALA) problemas.push(`A fala do prompt${n} tem ${contarPalavras(fala)} palavras (máximo ${LIMITE_FALA}).`);
  });
  if (!varios && contarPalavras(r.fala) > LIMITE_FALA) problemas.push(`A narração tem ${contarPalavras(r.fala)} palavras (máximo ${LIMITE_FALA}).`);
  if (r.storyboard.length !== 6) problemas.push(`O storyboard tem ${r.storyboard.length} quadros (são 6).`);
  if (r.prompt_storyboard_imagem.length > 1500) problemas.push(`O prompt da imagem do storyboard tem ${r.prompt_storyboard_imagem.length} caracteres (máximo 1500).`);
  const todas = [...r.hashtags.principais, ...r.hashtags.nicho, ...r.hashtags.descoberta].map((h) => h.toLowerCase());
  const vetadas = todas.filter((h) => /^#?(shopee|tiktokshop|tiktok|fyp|foryou|viral)$/.test(h));
  if (vetadas.length) problemas.push(`Hashtags vetadas: ${vetadas.join(", ")}.`);
  return problemas;
}
