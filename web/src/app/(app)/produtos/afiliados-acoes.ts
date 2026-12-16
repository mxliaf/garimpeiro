"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { lerPrintAfiliados } from "@/lib/gemini";
import { supabaseServidor } from "@/lib/supabase/server";

const TIPOS_IMAGEM = ["image/jpeg", "image/png", "image/webp"];

export type RespostaAfiliados =
  | { ok: true; afiliados: number; vendas: number | null; doPrint: boolean }
  | { ok: false; erro: string };

/** "74", "1,2 mil", "1.234" → número inteiro. */
function inteiro(v: unknown): number | undefined {
  if (typeof v === "number") return Number.isFinite(v) && v >= 0 ? Math.round(v) : undefined;
  const m = String(v ?? "")
    .toLowerCase()
    .match(/(\d[\d.,]*)\s*(mil|k)?/);
  if (!m) return undefined;
  const base = m[2] ? Number(m[1].replace(",", ".")) * 1000 : Number(m[1].replace(/[.,]/g, ""));
  return Number.isFinite(base) && base >= 0 && base < 2_000_000_000 ? Math.round(base) : undefined;
}

/**
 * Guarda quantos afiliados promoveram o produto: pelo print do aplicativo da Shopee
 * (a IA lê "74 Afiliados promoveram" e "1mil+ Vendido") ou pelo número digitado.
 */
export async function salvarAfiliados(form: FormData): Promise<RespostaAfiliados> {
  const supabase = await supabaseServidor();
  const { data: sessao } = await supabase.auth.getClaims();
  if (!sessao?.claims) redirect("/login");

  const id = String(form.get("id") ?? "");
  if (!z.uuid().safeParse(id).success) return { ok: false, erro: "Produto inválido." };

  let afiliados = inteiro(form.get("afiliados"));
  let vendas = inteiro(form.get("vendas"));
  let doPrint = false;

  const print = form.get("print");
  if (print instanceof File && print.size > 0) {
    if (!TIPOS_IMAGEM.includes(print.type) || print.size > 4_000_000) return { ok: false, erro: "Mande uma imagem (JPG, PNG ou WebP) de até 4 MB." };
    const lido = await lerPrintAfiliados(Buffer.from(await print.arrayBuffer()).toString("base64"), print.type);
    if (!lido) return { ok: false, erro: "Não consegui ler o print agora. Tente de novo ou digite o número." };
    if (lido.afiliados == null) return { ok: false, erro: "Não achei \"Afiliados promoveram\" nesse print. Mande o print da tela do produto no app da Shopee." };
    afiliados = inteiro(lido.afiliados);
    vendas = inteiro(lido.vendas) ?? vendas;
    doPrint = true;
  }
  if (afiliados === undefined) return { ok: false, erro: "Digite quantos afiliados promoveram ou mande o print do app." };

  const { data: atual, error: erroLer } = await supabase.from("produtos").select("vendas, dados_brutos").eq("id", id).maybeSingle();
  if (erroLer || !atual) return { ok: false, erro: "Produto não encontrado." };

  const brutos = (atual.dados_brutos ?? {}) as Record<string, unknown>;
  const { error } = await supabase
    .from("produtos")
    .update({
      afiliados,
      // as vendas do app ("1mil+ Vendido") são o total do anúncio: é com elas que os afiliados se comparam
      ...(vendas !== undefined ? { vendas } : {}),
      dados_brutos: {
        ...brutos,
        afiliados_em: new Date().toISOString(),
        ...(vendas !== undefined ? { vendas_fonte: "app" } : {}),
      },
      atualizado_em: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) return { ok: false, erro: "Não consegui salvar. Tente de novo." };

  revalidatePath("/");
  revalidatePath("/garimpo");
  revalidatePath(`/produtos/${id}`);
  return { ok: true, afiliados, vendas: vendas ?? atual.vendas ?? null, doPrint };
}
