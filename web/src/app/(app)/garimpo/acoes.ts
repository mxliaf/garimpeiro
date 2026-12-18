"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { temApiShopee } from "@/lib/shopee/api";
import { executarGarimpo, guardar, lerGuardado, type Resumo } from "@/lib/shopee/executar";
import { ConfigGarimpo } from "@/lib/shopee/garimpo";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServidor } from "@/lib/supabase/server";

export type EstadoGarimpo = { erro?: string; salvo?: boolean; resumo?: Resumo };

/** Botões da tela Garimpo: "Garimpar agora" (salva as escolhas e roda) e "Só salvar". */
export async function garimpar(_anterior: EstadoGarimpo, form: FormData): Promise<EstadoGarimpo> {
  const supabase = await supabaseServidor();
  const { data: sessao } = await supabase.auth.getClaims();
  if (!sessao?.claims) redirect("/login");

  const lido = ConfigGarimpo.safeParse({
    palavras: form.get("palavras"),
    comissaoMin: form.get("comissaoMin"),
    vendasMin: form.get("vendasMin"),
    vendasMax: form.get("vendasMax"),
    notaMin: form.get("notaMin"),
    precoMin: form.get("precoMin"),
    precoMax: form.get("precoMax"),
    porPalavra: form.get("porPalavra"),
    ignorar: form.get("ignorar") ?? "",
    diario: form.get("diario"),
  });
  if (!lido.success) {
    const primeiro = Object.values(z.flattenError(lido.error).fieldErrors).flat()[0];
    return { erro: primeiro ?? "Confira os campos." };
  }

  const banco = supabaseAdmin();
  const guardado = await lerGuardado(banco);
  try {
    if (form.get("acao") === "salvar") {
      await guardar(banco, { ...guardado, config: lido.data });
      return { salvo: true };
    }
    if (!temApiShopee()) return { erro: "Faltam as variáveis SHOPEE_AFFILIATE_APP_ID e SHOPEE_AFFILIATE_SECRET." };
    const resumo = await executarGarimpo(banco, lido.data, "botao");
    await guardar(banco, { config: lido.data, ultima: resumo });
    revalidatePath("/");
    revalidatePath("/garimpo");
    return { resumo };
  } catch (e) {
    console.error("garimpo:", e instanceof Error ? e.message : e);
    return { erro: "O garimpo falhou agora. Tente de novo em alguns minutos." };
  }
}
