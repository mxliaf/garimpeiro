"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServidor } from "@/lib/supabase/server";

async function clienteLogado() {
  const supabase = await supabaseServidor();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");
  return supabase;
}

export async function favoritar(id: string, valor: boolean): Promise<{ ok: boolean }> {
  if (!z.uuid().safeParse(id).success) return { ok: false };
  const supabase = await clienteLogado();
  const { error } = await supabase.from("produtos").update({ favorito: valor }).eq("id", id);
  return { ok: !error };
}

export async function apagarProduto(id: string): Promise<{ ok: false; erro: string } | never> {
  if (!z.uuid().safeParse(id).success) return { ok: false, erro: "Produto inválido." };
  const supabase = await clienteLogado();
  const { error } = await supabase.from("produtos").delete().eq("id", id);
  if (error) return { ok: false, erro: "Não consegui apagar. Tente de novo." };
  // fotos do anúncio que foram enviadas para este produto
  try {
    const pasta = supabaseAdmin().storage.from("fotos");
    const { data: fotos } = await pasta.list(`produtos/${id}`, { limit: 100 });
    if (fotos?.length) await pasta.remove(fotos.map((f) => `produtos/${id}/${f.name}`));
  } catch (erro) {
    console.error("apagar produto: fotos ficaram no armazenamento", erro instanceof Error ? erro.message : erro);
  }
  redirect("/");
}
