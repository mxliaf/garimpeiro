/** Nichos do Garimpeiro: mesma lista e mesma regra do garimpo/nichos.py (Python). */

export const NICHOS: Record<string, string[]> = {
  Pet: ["pet", "cachorro", "gato", "coleira", "comedouro", "bebedouro", "arranhador", "dog", "cat"],
  "Bebê e infantil": ["bebe", "infantil", "crianca", "brinquedo", "mamadeira", "fralda", "baby", "kids", "toy"],
  Cozinha: ["cozinha", "panela", "frigideira", "faca", "talher", "pote", "garrafa", "copo", "caneca", "liquidificador", "air fryer", "airfryer", "mixer", "fatiador", "ralador", "marmita", "seladora", "selador", "tabua", "escorredor", "kitchen", "cook"],
  "Casa e organização": ["casa", "organizador", "organizacao", "prateleira", "gancho", "cabide", "luminaria", "abajur", "led", "limpeza", "vassoura", "rodo", "tapete", "cortina", "almofada", "decoracao", "home", "cleaning", "organizer", "lamp"],
  "Beleza e cuidados": ["beleza", "maquiagem", "batom", "pincel", "skincare", "serum", "creme", "cabelo", "escova", "secador", "chapinha", "unha", "perfume", "beauty", "makeup", "hair"],
  "Fitness e saúde": ["fitness", "saude", "academia", "legging", "top", "elastico", "halter", "yoga", "massageador", "postura", "gym", "workout", "massage"],
  Moda: ["moda", "vestido", "blusa", "camiseta", "calca", "saia", "conjunto", "jaqueta", "tenis", "sandalia", "bolsa", "mochila", "relogio", "oculos", "brinco", "colar", "acessorio", "sapato", "scarpin", "tamanco", "salto", "sapatilha", "rasteira", "papete", "chinelo", "bota", "macacao", "pantalona", "cropped", "roupa", "fashion", "dress", "shoes"],
  "Eletrônicos e gadgets": ["eletronico", "fone", "carregador", "cabo", "suporte", "celular", "smartwatch", "caixa de som", "bluetooth", "usb", "camera", "gadget", "wireless", "charger", "phone"],
  Carro: ["carro", "automotivo", "veicular", "car"],
  Ferramentas: ["ferramenta", "furadeira", "parafusadeira", "chave", "trena", "tool", "drill"],
};
export const OUTROS = "Outros";
export const LISTA_NICHOS = [...Object.keys(NICHOS), OUTROS];

const normalizar = (t: string) =>
  ` ${t.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ")} `;
const escapar = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Devolve um nicho da lista. Aceita o nome exato do nicho ou classifica pelas palavras do texto. */
export function classificarNicho(...textos: (string | null | undefined)[]): string {
  const exato = LISTA_NICHOS.find((n) => textos.some((t) => t && normalizar(t) === normalizar(n)));
  if (exato) return exato;
  const texto = normalizar(textos.filter(Boolean).join(" "));
  for (const [nicho, palavras] of Object.entries(NICHOS)) {
    if (palavras.some((p) => new RegExp(`\\b${escapar(p)}(s|es)?\\b`).test(texto))) return nicho;
  }
  return OUTROS;
}
