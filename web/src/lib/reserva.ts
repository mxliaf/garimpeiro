import type { DadosProduto } from "@/lib/estudio/instrucoes";

/**
 * Garimpeiro reserva: artefato no Claude com as mesmas regras do Estúdio, para quando o Gemini está lotado.
 * Ele não acessa a internet, então os dados do produto vão pela área de transferência neste formato.
 * Mudou os títulos aqui? Mude também em plano-b-claude/pedido.js (lerColado e separarTexto).
 */
export const URL_RESERVA = "https://claude.ai/artifact/4AEBb2EE6zYdqJ4JStCa7o";
export const MARCA_RESERVA = "[GARIMPEIRO]";

/** `id`: com o conector ligado, o reserva busca as fotos por ele. */
export type ProdutoReserva = { nome: string; texto: string; id?: string };

/** Textos do produto que o reserva precisa. O preço fica de fora: ele nunca entra no vídeo. */
export function produtoParaReserva(p: DadosProduto, ficha?: { texto: string; frase_en: string } | null): ProdutoReserva {
  const detalhes = [
    p.loja ? `Loja: ${p.loja}` : "",
    p.nicho ? `Categoria: ${p.nicho}` : "",
    p.vendas ? `Vendidos (prova social real): ${p.vendas}` : "",
    p.avaliacao ? `Nota (prova social real): ${p.avaliacao}` : "",
    p.detalhes?.slice(0, 2700) ?? "",
  ].filter(Boolean);
  const partes: [string, string][] = [
    ["DESCRIÇÃO", p.descricao?.trim().slice(0, 3000) ?? ""],
    ["DETALHES DO ANÚNCIO", detalhes.join("\n")],
    ["FICHA VISUAL", ficha?.texto.trim().slice(0, 4000) ?? ""],
    ["FRASE DO PRODUTO EM INGLÊS", ficha?.frase_en.trim().slice(0, 600) ?? ""],
  ];
  return { nome: p.titulo, texto: partes.filter(([, v]) => v).map(([t, v]) => `${t}\n${v}`).join("\n\n") };
}

/** O que vai para a área de transferência: o produto e as opções marcadas na tela. */
export function textoParaColar(p: ProdutoReserva, o: { tipo: string; estilo: string; destino: string; observacao: string }): string {
  return [
    MARCA_RESERVA,
    `Nome: ${p.nome.replace(/\s+/g, " ")}`,
    p.id ? `Produto: app:${p.id}` : null,
    `Tipo: ${o.tipo}`,
    `Estilo: ${o.estilo}`,
    `Destino: ${o.destino}`,
    o.observacao.trim() ? `Pedido extra: ${o.observacao.trim().replace(/\s+/g, " ")}` : null,
    "",
    p.texto,
  ]
    .filter((l) => l !== null)
    .join("\n");
}
