import { z } from "zod";

/** Validação dos dados de um produto (extensão, tela Adicionar). Entende números no formato brasileiro. */

const numero = z.preprocess((v) => {
  if (v === null || v === undefined || v === "") return undefined;
  if (typeof v === "number") return v;
  // aceita "R$ 1.234,56", "12,5%", "3,3 mil", "10 mil+", "5 mil+ por mês", "2k", "1,2 mi", "5.234 vendidos"
  const m = String(v)
    .toLowerCase()
    .match(/(\d[\d.,]*)\s*(?:(milh[oõ]es|milh[aã]o|mil|mi|k)(?![a-zà-ú]))?/);
  if (!m) return undefined;
  const fator = m[2]?.startsWith("mi") && m[2] !== "mil" ? 1_000_000 : m[2] ? 1000 : 1;
  const limpo = m[1]
    .replace(/[.,]$/, "")
    .replace(/\.(?=\d{3}(\D|$))/g, "")
    .replace(",", ".");
  const n = Number(limpo);
  return Number.isFinite(n) ? n * fator : undefined;
}, z.number().nonnegative().optional());

const url = z.url({ protocol: /^https?$/ }).max(2000).optional().or(z.literal("").transform(() => undefined));

export const Produto = z.object({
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
  /** "Afiliados promoveram", do aplicativo da Shopee. */
  afiliados: numero,
  avaliacao: numero,
  loja: z.string().trim().max(200).optional(),
  nicho: z.string().trim().max(60).optional(),
  imagem_url: url,
  link_produto: url,
  link_afiliado: url,
  texto_capturado: z.string().max(20_000).optional(),
  // vindos da extensão: fotos do anúncio, de que é cada foto, variações e especificações
  fotos: z.array(z.url({ protocol: /^https$/ }).max(2000)).max(20).optional(),
  legendas_fotos: z.record(z.string().max(2000), z.string().max(120)).optional(),
  variacoes: z
    .array(
      z.object({
        grupo: z.string().trim().max(40),
        opcoes: z.array(z.object({ nome: z.string().trim().max(80), foto: z.string().max(2000).optional() })).max(80),
      }),
    )
    .max(6)
    .optional(),
  especificacoes: z.array(z.object({ nome: z.string().trim().max(60), valor: z.string().trim().max(300) })).max(40).optional(),
  dados_brutos: z.record(z.string(), z.unknown()).optional(),
}).refine((p) => p.titulo || (p.texto_capturado && p.texto_capturado.trim().length >= 20), {
  message: "Mande o título do produto ou o texto da página (texto_capturado).",
  path: ["titulo"],
});

export const CAMPOS_DA_IA = [
  "titulo", "preco", "preco_original", "comissao_pct", "comissao_valor",
  "vendas", "avaliacao", "loja", "nicho", "descricao",
] as const;


/** Códigos do item e da loja tirados do link (para não duplicar o mesmo produto). */
export function idsDoLink(link: string | undefined): { fonte?: "shopee" | "tiktok"; origem_id?: string; loja_id?: string } {
  if (!link) return {};
  let m: RegExpMatchArray | null;
  if (/shopee\./i.test(link)) {
    // nome-i.<loja>.<item>, /product/<loja>/<item> e /opaanlp/<loja>/<item> (para onde o link curto leva)
    if ((m = link.match(/-i\.(\d+)\.(\d+)/)) || (m = link.match(/\/(?:product|opaanlp)\/(\d+)\/(\d+)/))) {
      return { fonte: "shopee", loja_id: m[1], origem_id: m[2] };
    }
    // página da oferta no portal de afiliados: affiliate.shopee.com.br/offer/product_offer/<item>
    if ((m = link.match(/\/offer\/product_offer\/(\d+)/))) return { fonte: "shopee", origem_id: m[1] };
    return { fonte: "shopee" };
  }
  if (/tiktok/i.test(link)) {
    m = link.match(/product(?:_id)?[/=](\d{8,})/i) ?? link.match(/\/pdp\/[^/]*\/(\d{8,})/) ?? link.match(/\/(\d{12,})(?:[/?#]|$)/);
    return { fonte: "tiktok", origem_id: m?.[1] };
  }
  return {};
}
