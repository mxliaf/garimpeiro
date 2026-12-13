import { z } from "zod";

/** Validação dos dados de um produto (extensão, tela Adicionar). Entende números no formato brasileiro. */

const numero = z.preprocess((v) => {
  if (v === null || v === undefined || v === "") return undefined;
  if (typeof v === "number") return v;
  // aceita "R$ 1.234,56", "12,5%", "3,3 mil", "10 mil+", "2k", "1,2 mi"
  const texto = String(v).toLowerCase().replace(/r\$|%|\+|\s|vendid[oa]s?/g, "");
  const fator = /(mi|milh[oõ]es|milhao)$/.test(texto) ? 1_000_000 : /(mil|k)$/.test(texto) ? 1000 : 1;
  const limpo = texto
    .replace(/(milh[oõ]es|milhao|mil|mi|k)$/, "")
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
  avaliacao: numero,
  loja: z.string().trim().max(200).optional(),
  nicho: z.string().trim().max(60).optional(),
  imagem_url: url,
  link_produto: url,
  link_afiliado: url,
  texto_capturado: z.string().max(20_000).optional(),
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
    if ((m = link.match(/-i\.(\d+)\.(\d+)/)) || (m = link.match(/\/product\/(\d+)\/(\d+)/))) {
      return { fonte: "shopee", loja_id: m[1], origem_id: m[2] };
    }
    return { fonte: "shopee" };
  }
  if (/tiktok/i.test(link)) {
    m = link.match(/product(?:_id)?[/=](\d{8,})/i) ?? link.match(/\/pdp\/[^/]*\/(\d{8,})/) ?? link.match(/\/(\d{12,})(?:[/?#]|$)/);
    return { fonte: "tiktok", origem_id: m?.[1] };
  }
  return {};
}
