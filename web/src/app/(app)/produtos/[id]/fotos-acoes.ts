"use server";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { fichaDe, fotosDoProduto, garantirFicha, MAX_FOTOS, type FichaVisual } from "@/lib/estudio/ficha";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServidor } from "@/lib/supabase/server";

/** Fotos do anúncio que a usuária baixou e envia, descrição do anúncio e ficha visual. */

const TIPOS = ["image/jpeg", "image/png", "image/webp"];
const PASTA = "fotos";

export type EstadoFotos = { fotos: string[]; capa: string | null; ficha: FichaVisual | null };
export type RespostaFotos = ({ ok: true } & EstadoFotos) | { ok: false; erro: string };

const Id = z.uuid();

async function abrir(produtoId: string) {
  if (!Id.safeParse(produtoId).success) return null;
  const supabase = await supabaseServidor();
  const { data: sessao } = await supabase.auth.getClaims();
  if (!sessao?.claims) return null;
  const { data: p } = await supabase.from("produtos").select("imagem_url, dados_brutos").eq("id", produtoId).maybeSingle();
  if (!p) return null;
  const brutos = (p.dados_brutos ?? {}) as Record<string, unknown>;
  const enviadas = Array.isArray(brutos.fotos) ? (brutos.fotos as string[]) : [];
  return { supabase, capa: p.imagem_url as string | null, brutos, enviadas };
}

function estado(capa: string | null, brutos: Record<string, unknown>): EstadoFotos {
  return { fotos: fotosDoProduto(capa, brutos), capa, ficha: fichaDe(brutos) };
}

/** Caminho no espaço "fotos" de uma foto enviada aqui (fotos de fora, como as da extensão, não são nossas). */
function caminhoNosso(url: string, produtoId: string) {
  const marca = `/storage/v1/object/public/${PASTA}/`;
  const i = url.indexOf(marca);
  if (i < 0) return null;
  const caminho = decodeURIComponent(url.slice(i + marca.length));
  return caminho.startsWith(`produtos/${produtoId}/`) ? caminho : null;
}

export async function adicionarFoto(produtoId: string, form: FormData): Promise<RespostaFotos> {
  const ctx = await abrir(produtoId);
  if (!ctx) return { ok: false, erro: "Sua sessão expirou ou o produto não existe." };
  const foto = form.get("foto");
  if (!(foto instanceof File) || !TIPOS.includes(foto.type) || foto.size === 0 || foto.size > 2_000_000) {
    return { ok: false, erro: "A foto precisa ser JPG, PNG ou WebP de até 2 MB." };
  }
  if (fotosDoProduto(ctx.capa, ctx.brutos).length >= MAX_FOTOS) return { ok: false, erro: `Cabem até ${MAX_FOTOS} fotos por produto.` };

  const caminho = `produtos/${produtoId}/${randomUUID()}.${foto.type.split("/")[1]}`;
  const armazenamento = supabaseAdmin().storage.from(PASTA);
  const { error } = await armazenamento.upload(caminho, foto, { contentType: foto.type });
  if (error) {
    console.error("fotos: erro ao subir", error.message);
    return { ok: false, erro: "Não consegui guardar a foto. Tente de novo." };
  }
  const url = armazenamento.getPublicUrl(caminho).data.publicUrl;
  const brutos = { ...ctx.brutos, fotos: [...ctx.enviadas, url] };
  const capa = ctx.capa ?? url;
  const { error: e } = await ctx.supabase.from("produtos").update({ dados_brutos: brutos, imagem_url: capa }).eq("id", produtoId);
  if (e) {
    await armazenamento.remove([caminho]);
    return { ok: false, erro: "Não consegui guardar a foto. Tente de novo." };
  }
  return { ok: true, ...estado(capa, brutos) };
}

export async function removerFoto(produtoId: string, url: string): Promise<RespostaFotos> {
  const ctx = await abrir(produtoId);
  if (!ctx) return { ok: false, erro: "Sua sessão expirou ou o produto não existe." };
  const enviadas = ctx.enviadas.filter((u) => u !== url);
  const brutos = { ...ctx.brutos, fotos: enviadas };
  const capa = ctx.capa === url ? (enviadas[0] ?? null) : ctx.capa;
  const { error } = await ctx.supabase.from("produtos").update({ dados_brutos: brutos, imagem_url: capa }).eq("id", produtoId);
  if (error) return { ok: false, erro: "Não consegui tirar a foto. Tente de novo." };
  const caminho = caminhoNosso(url, produtoId);
  if (caminho) await supabaseAdmin().storage.from(PASTA).remove([caminho]);
  return { ok: true, ...estado(capa, brutos) };
}

export async function usarComoCapa(produtoId: string, url: string): Promise<RespostaFotos> {
  const ctx = await abrir(produtoId);
  if (!ctx) return { ok: false, erro: "Sua sessão expirou ou o produto não existe." };
  if (!fotosDoProduto(ctx.capa, ctx.brutos).includes(url)) return { ok: false, erro: "Foto não encontrada." };
  // a capa antiga (ex.: a da extensão) continua na lista
  const enviadas = ctx.capa && ctx.capa !== url && !ctx.enviadas.includes(ctx.capa) ? [ctx.capa, ...ctx.enviadas] : ctx.enviadas;
  const brutos = { ...ctx.brutos, fotos: enviadas };
  const { error } = await ctx.supabase.from("produtos").update({ dados_brutos: brutos, imagem_url: url }).eq("id", produtoId);
  if (error) return { ok: false, erro: "Não consegui trocar a capa. Tente de novo." };
  return { ok: true, ...estado(url, brutos) };
}

/** Lê as fotos com o Gemini (de novo) e guarda a ficha visual. */
export async function lerFotos(produtoId: string): Promise<RespostaFotos> {
  const ctx = await abrir(produtoId);
  if (!ctx) return { ok: false, erro: "Sua sessão expirou ou o produto não existe." };
  if (!fotosDoProduto(ctx.capa, ctx.brutos).length) return { ok: false, erro: "Envie pelo menos uma foto." };
  let ficha: FichaVisual | null;
  try {
    ficha = await garantirFicha(ctx.supabase, produtoId, true);
  } catch (erro) {
    console.error("fotos: erro ao ler", erro instanceof Error ? erro.message : erro);
    return { ok: false, erro: "O Gemini não conseguiu ler as fotos agora. Tente de novo em um minuto." };
  }
  if (!ficha) return { ok: false, erro: "Não consegui abrir as fotos. Envie de novo em JPG ou PNG." };
  return { ok: true, ...estado(ctx.capa, { ...ctx.brutos, ficha_visual: ficha }) };
}

const Correcao = z.object({ texto: z.string().trim().min(10).max(4000), frase_en: z.string().trim().min(10).max(600) });

/** A usuária corrigiu a ficha: vale a versão dela (não é relida sozinha). */
export async function salvarFicha(produtoId: string, entrada: z.input<typeof Correcao>): Promise<RespostaFotos> {
  const lido = Correcao.safeParse(entrada);
  if (!lido.success) return { ok: false, erro: "A ficha ficou curta demais." };
  const ctx = await abrir(produtoId);
  if (!ctx) return { ok: false, erro: "Sua sessão expirou ou o produto não existe." };
  const anterior = fichaDe(ctx.brutos);
  const ficha: FichaVisual = {
    ...lido.data,
    fotos: anterior?.fotos ?? fotosDoProduto(ctx.capa, ctx.brutos),
    editada: true,
    gerada_em: new Date().toISOString(),
  };
  const brutos = { ...ctx.brutos, ficha_visual: ficha };
  const { error } = await ctx.supabase.from("produtos").update({ dados_brutos: brutos }).eq("id", produtoId);
  if (error) return { ok: false, erro: "Não consegui salvar. Tente de novo." };
  return { ok: true, ...estado(ctx.capa, brutos) };
}

export async function salvarDescricao(produtoId: string, texto: string): Promise<{ ok: boolean; erro?: string }> {
  const lido = z.string().trim().max(10_000).safeParse(texto);
  if (!lido.success) return { ok: false, erro: "Texto grande demais (máximo 10 mil letras)." };
  const ctx = await abrir(produtoId);
  if (!ctx) return { ok: false, erro: "Sua sessão expirou ou o produto não existe." };
  const { error } = await ctx.supabase.from("produtos").update({ descricao: lido.data || null }).eq("id", produtoId);
  return error ? { ok: false, erro: "Não consegui salvar. Tente de novo." } : { ok: true };
}
