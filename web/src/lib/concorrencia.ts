/**
 * Concorrência de um produto: quantos afiliados já promoveram × quantas vendas ele tem.
 * O número de afiliados só aparece no aplicativo da Shopee ("74 Afiliados promoveram"):
 * ele entra no Garimpeiro pelo print do app ou digitado.
 *
 * Regras:
 *  - afiliados maior ou igual às vendas → descartar, sempre;
 *  - menos de 200 afiliados → pouca concorrência;
 *  - 200 ou mais → vale pela proporção: a partir de 10 vendas por afiliado é boa.
 */
export const LIMITE_AFILIADOS = 200;
export const PROPORCAO_BOA = 10;

export type NivelConcorrencia = "conferir" | "descartar" | "pouca" | "boa" | "alta";

export type Concorrencia = {
  nivel: NivelConcorrencia;
  texto: string;
  /** Vendas por afiliado (vendas ÷ afiliados), quando os dois números existem. */
  porAfiliado: number | null;
};

export function concorrencia(afiliados: number | null | undefined, vendas: number | null | undefined): Concorrencia {
  if (afiliados == null) return { nivel: "conferir", texto: "Conferir afiliados", porAfiliado: null };
  if (vendas == null) return { nivel: "conferir", texto: "Falta o nº de vendas", porAfiliado: null };
  const porAfiliado = afiliados > 0 ? vendas / afiliados : null;
  if (afiliados >= vendas) return { nivel: "descartar", texto: "Mais afiliados que vendas", porAfiliado };
  if (afiliados < LIMITE_AFILIADOS) return { nivel: "pouca", texto: "Pouca concorrência", porAfiliado };
  if ((porAfiliado ?? 0) >= PROPORCAO_BOA) return { nivel: "boa", texto: "Boa proporção", porAfiliado };
  return { nivel: "alta", texto: "Muita concorrência", porAfiliado };
}

export const CORES_CONCORRENCIA: Record<NivelConcorrencia, string> = {
  conferir: "bg-zinc-100 text-zinc-600",
  descartar: "bg-red-100 text-red-700",
  pouca: "bg-emerald-100 text-emerald-800",
  boa: "bg-lime-100 text-lime-800",
  alta: "bg-amber-100 text-amber-800",
};

/** "13 vendas por afiliado", "0,5 venda por afiliado". */
export function textoPorAfiliado(n: number | null): string | null {
  if (n == null || !Number.isFinite(n)) return null;
  const valor = n >= 10 ? Math.round(n).toLocaleString("pt-BR") : n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  return `${valor} ${n >= 2 ? "vendas" : "venda"} por afiliado`;
}
