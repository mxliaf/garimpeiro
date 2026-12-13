"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import { lerPrintProduto, type PrintLido } from "@/lib/gemini";
import { classificarNicho } from "@/lib/nichos";
import { Produto } from "@/lib/produto";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServidor } from "@/lib/supabase/server";

const TIPOS_IMAGEM = ["image/jpeg", "image/png", "image/webp"];

async function exigirLogin() {
  const supabase = await supabaseServidor();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");
  return supabase;
}

export type RespostaPrint = { ok: true; dados: PrintLido } | { ok: false; erro: string };

export async function lerPrint(form: FormData): Promise<RespostaPrint> {
  await exigirLogin();
  const arquivo = form.get("print");
  if (!(arquivo instanceof File) || !TIPOS_IMAGEM.includes(arquivo.type) || arquivo.size > 4_000_000) {
    return { ok: false, erro: "Mande uma imagem (JPG, PNG ou WebP) de até 4 MB." };
  }
  const base64 = Buffer.from(await arquivo.arrayBuffer()).toString("base64");
  const dados = await lerPrintProduto(base64, arquivo.type);
  if (!dados) return { ok: false, erro: "Não consegui ler o print agora. Tente de novo ou preencha à mão." };
  return { ok: true, dados };
}

export type EstadoSalvar = { erro?: string; campos?: Record<string, string[]> };

export async function salvarProduto(_anterior: EstadoSalvar, form: FormData): Promise<EstadoSalvar> {
  const supabase = await exigirLogin();

  const texto = (k: string) => {
    const v = form.get(k);
    return typeof v === "string" && v.trim() ? v.trim() : undefined;
  };
  const lido = Produto.safeParse({
    fonte: texto("fonte") ?? "manual",
    titulo: texto("titulo"),
    descricao: texto("descricao"),
    preco: texto("preco"),
    preco_original: texto("preco_original"),
    comissao_pct: texto("comissao_pct"),
    comissao_valor: texto("comissao_valor"),
    vendas: texto("vendas"),
    avaliacao: texto("avaliacao"),
    loja: texto("loja"),
    nicho: texto("nicho"),
    imagem_url: texto("imagem_url"),
    link_produto: texto("link_produto"),
    link_afiliado: texto("link_afiliado"),
  });
  if (!lido.success || !lido.data.titulo) {
    const erros = lido.success ? { titulo: ["Escreva o nome do produto."] } : z.flattenError(lido.error).fieldErrors;
    return { erro: "Confira os campos marcados.", campos: erros as Record<string, string[]> };
  }
  const p = lido.data;

  // foto recortada do print → espaço "fotos" do Supabase
  let imagemUrl = p.imagem_url;
  const foto = form.get("foto");
  if (foto instanceof File && foto.size > 0) {
    if (!TIPOS_IMAGEM.includes(foto.type) || foto.size > 2_000_000) return { erro: "A foto precisa ser JPG, PNG ou WebP de até 2 MB." };
    const caminho = `manual/${randomUUID()}.${foto.type.split("/")[1]}`;
    const armazenamento = supabaseAdmin().storage.from("fotos");
    const { error } = await armazenamento.upload(caminho, foto, { contentType: foto.type });
    if (error) {
      console.error("novo produto: erro ao subir foto", error.message);
      return { erro: "Não consegui guardar a foto. Tente de novo." };
    }
    imagemUrl = armazenamento.getPublicUrl(caminho).data.publicUrl;
  }

  const { data, error } = await supabase
    .from("produtos")
    .insert({
      ...p,
      titulo: p.titulo,
      imagem_url: imagemUrl,
      nicho: classificarNicho(p.nicho, p.titulo),
      vendas: p.vendas === undefined ? undefined : Math.round(p.vendas),
      dados_brutos: { origem: "tela_adicionar" },
    })
    .select("id")
    .single();
  if (error || !data) {
    console.error("novo produto: erro ao salvar", error?.message);
    return { erro: "Não consegui salvar. Tente de novo." };
  }
  redirect(`/produtos/${data.id}`);
}
