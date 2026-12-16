"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { lerPrintProduto, type PrintLido } from "@/lib/gemini";
import { classificarNicho } from "@/lib/nichos";
import { idsDoLink, Produto } from "@/lib/produto";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServidor } from "@/lib/supabase/server";
import { ofertaDoItem, temApiShopee } from "@/lib/shopee/api";
import { acharExistente, extrasDaApi, gravarDaApi } from "@/lib/shopee/executar";
import { nichoDe, ofertaParaProduto } from "@/lib/shopee/garimpo";
import { itemDoLink } from "@/lib/shopee/link";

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
    afiliados: texto("afiliados"),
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
      afiliados: p.afiliados === undefined ? undefined : Math.round(p.afiliados),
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

// ---------- só o link da Shopee ----------

/** `link` volta junto com o erro para o campo não ficar vazio. */
export type EstadoLink = { erro?: string; link?: string };

/** Cola o link (até o do "Compartilhar" do app) e a API de Afiliados traz o resto. */
export async function adicionarPorLink(_anterior: EstadoLink, form: FormData): Promise<EstadoLink> {
  const supabase = await exigirLogin();
  const texto = String(form.get("link") ?? "").trim().slice(0, 2000);
  if (!temApiShopee()) return { erro: "A API da Shopee não está configurada neste servidor.", link: texto };
  const item = await itemDoLink(texto);
  if ("erro" in item) return { erro: item.erro, link: texto };

  let id: string;
  try {
    const oferta = await ofertaDoItem(item.itemId);
    if (!oferta) {
      return {
        erro: "A Shopee não tem oferta de afiliado para esse produto (ele não paga comissão), ou o anúncio saiu do ar.",
        link: texto,
      };
    }
    const p = ofertaParaProduto(oferta);
    const r = await gravarDaApi(supabase, p, await acharExistente(supabase, p.origem_id), {
      nicho: nichoDe("", p.titulo),
      extras: extrasDaApi(p),
      origem: "link",
    });
    if ("erro" in r) throw new Error(r.erro);
    id = r.id;
  } catch (e) {
    console.error("produto pelo link:", e instanceof Error ? e.message : e);
    return { erro: "Não consegui buscar esse produto agora. Tente de novo em alguns segundos.", link: texto };
  }
  revalidatePath("/");
  revalidatePath("/garimpo");
  redirect(`/produtos/${id}`);
}

// ---------- importação por planilha ----------

const LinhaPlanilha = z
  .object({ linha: z.number().int() })
  .catchall(z.union([z.string().max(10_000), z.number()]));

export type ResultadoImportar = {
  criados: number;
  atualizados: number;
  erros: { linha: number; motivo: string }[];
};

const LIMITES: Partial<Record<keyof z.infer<typeof Produto>, [number, string]>> = {
  avaliacao: [5, "nota acima de 5"],
  comissao_pct: [100, "comissão acima de 100%"],
  preco: [10_000_000, "preço grande demais"],
  preco_original: [10_000_000, "preço grande demais"],
  comissao_valor: [10_000_000, "comissão grande demais"],
  vendas: [2_000_000_000, "vendidos grande demais"],
};

/** "Garrafa-Termica-500ml-i.123.456" → "Garrafa Termica 500ml" (quando a planilha só tem o link). */
function nomeDoLink(link?: string) {
  if (!link || !/shopee\./i.test(link)) return undefined;
  try {
    const trecho = decodeURIComponent(new URL(link).pathname.split("/").pop() ?? "").replace(/-i\.\d+\.\d+$/, "");
    const nome = trecho.replace(/[-_]+/g, " ").trim();
    return nome.length >= 4 && !/^\d+$/.test(nome) ? nome : undefined;
  } catch {
    return undefined;
  }
}

function plataforma(v: unknown): "shopee" | "tiktok" | "manual" | undefined {
  const t = String(v ?? "").toLowerCase();
  if (t.includes("shopee")) return "shopee";
  if (t.includes("tiktok") || t.includes("tik tok")) return "tiktok";
  if (t) return "manual";
  return undefined;
}

/** Recebe até 50 linhas por vez (a tela manda em lotes e mostra o progresso). */
export async function importarProdutos(entrada: unknown, arquivo: string): Promise<ResultadoImportar> {
  const supabase = await exigirLogin();
  const resultado: ResultadoImportar = { criados: 0, atualizados: 0, erros: [] };
  const lote = z.array(LinhaPlanilha).max(50).safeParse(entrada);
  if (!lote.success) return { ...resultado, erros: [{ linha: 0, motivo: "Lote inválido." }] };

  type Extras = { link_oferta?: string; ideia_video?: string };
  type Pronto = { linha: number; dados: Record<string, unknown>; extras: Extras; fonte: string; origem_id?: string; link?: string; titulo: string };
  const prontos: Pronto[] = [];

  for (const { linha, ...bruto } of lote.data) {
    const texto = (k: string) => (bruto[k] === undefined ? undefined : String(bruto[k]).trim() || undefined);
    const link = texto("link_produto");
    const oferta = /^https?:\/\//i.test(texto("link_oferta") ?? "") ? texto("link_oferta")!.slice(0, 2000) : undefined;
    const ids = [link, texto("link_afiliado"), oferta].map(idsDoLink).find((x) => x.origem_id) ?? idsDoLink(link ?? texto("link_afiliado"));
    const lido = Produto.safeParse({
      fonte: plataforma(bruto.fonte) ?? ids.fonte ?? "manual",
      origem_id: ids.origem_id,
      loja_id: ids.loja_id,
      titulo: texto("titulo") ?? nomeDoLink(link),
      descricao: texto("descricao"),
      preco: bruto.preco,
      preco_original: bruto.preco_original,
      comissao_pct: bruto.comissao_pct,
      comissao_valor: bruto.comissao_valor,
      vendas: bruto.vendas,
      avaliacao: bruto.avaliacao,
      loja: texto("loja"),
      nicho: texto("nicho"),
      imagem_url: texto("imagem_url"),
      link_produto: link,
      link_afiliado: texto("link_afiliado"),
    });
    if (!lido.success) {
      const [campo, msgs] = Object.entries(z.flattenError(lido.error).fieldErrors)[0] ?? ["", []];
      const nome =
        campo === "titulo" ? "sem nome do produto" : campo.includes("link") || campo === "imagem_url" ? "link inválido" : `valor estranho em ${campo}`;
      resultado.erros.push({ linha, motivo: msgs?.length ? nome : "linha inválida" });
      continue;
    }
    const p = lido.data;
    if (!p.titulo) {
      resultado.erros.push({ linha, motivo: "sem nome do produto" });
      continue;
    }
    const fora = (Object.entries(LIMITES) as [keyof typeof p, [number, string]][]).find(
      ([k, [max]]) => typeof p[k] === "number" && (p[k] as number) > max,
    );
    if (fora) {
      resultado.erros.push({ linha, motivo: fora[1][1] });
      continue;
    }
    // só os campos que vieram preenchidos (para não apagar o que já existe ao atualizar)
    const dados = Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined));
    if (typeof dados.vendas === "number") dados.vendas = Math.round(dados.vendas);
    dados.nicho = classificarNicho(p.nicho, p.titulo);
    const extras: Extras = {};
    if (oferta) extras.link_oferta = oferta;
    const ideia = texto("ideia_video")?.slice(0, 1000);
    if (ideia) extras.ideia_video = ideia;
    prontos.push({ linha, dados, extras, fonte: p.fonte, origem_id: p.origem_id, link: p.link_produto, titulo: p.titulo });
  }
  if (!prontos.length) return resultado;

  // o que já está no banco: mesmo item da loja, mesmo link ou mesmo nome
  const unicos = <T,>(xs: (T | undefined)[]) => [...new Set(xs.filter((x): x is T => x !== undefined))];
  const ids = unicos(prontos.map((p) => p.origem_id));
  const links = unicos(prontos.map((p) => p.link));
  const titulos = unicos(prontos.map((p) => p.titulo));
  const campos = "id, fonte, origem_id, link_produto, titulo, dados_brutos";
  const buscas = await Promise.all([
    ids.length ? supabase.from("produtos").select(campos).in("origem_id", ids) : null,
    links.length ? supabase.from("produtos").select(campos).in("link_produto", links) : null,
    supabase.from("produtos").select(campos).in("titulo", titulos),
  ]);
  const erroBusca = buscas.find((b) => b?.error)?.error;
  if (erroBusca) {
    console.error("planilha: erro ao procurar existentes", erroBusca.message);
    return { ...resultado, erros: [...resultado.erros, ...prontos.map((p) => ({ linha: p.linha, motivo: "não consegui gravar, tente de novo" }))] };
  }
  type Existente = {
    id: string;
    fonte: string;
    origem_id: string | null;
    link_produto: string | null;
    titulo: string;
    dados_brutos: Record<string, unknown> | null;
  };
  const existentes = buscas.flatMap((b) => (b?.data ?? []) as Existente[]);
  const acharExistente = (p: Pronto) =>
    existentes.find((e) => p.origem_id && e.fonte === p.fonte && e.origem_id === p.origem_id) ??
    existentes.find((e) => p.link && e.link_produto === p.link) ??
    existentes.find((e) => e.titulo === p.titulo);

  // a mesma linha repetida na planilha: vale a última
  const porChave = new Map<string, Pronto & { existente?: Existente }>();
  for (const p of prontos) {
    const existente = acharExistente(p);
    const chave = existente ? `id:${existente.id}` : p.origem_id ? `o:${p.fonte}:${p.origem_id}` : p.link ? `l:${p.link}` : `t:${p.titulo}`;
    const anterior = porChave.get(chave);
    porChave.set(chave, { ...p, dados: { ...anterior?.dados, ...p.dados }, extras: { ...anterior?.extras, ...p.extras }, existente });
  }

  const marca = { origem: "planilha", arquivo: arquivo.slice(0, 200) };
  const atualizar = [...porChave.values()].filter((p) => p.existente);
  const criar = [...porChave.values()].filter((p) => !p.existente);

  await Promise.all(
    atualizar.map(async (p) => {
      const { fonte, ...semFonte } = p.dados;
      const e = p.existente!;
      // um produto cadastrado à mão que agora ganhou o link da Shopee passa a ser "da Shopee":
      // assim a extensão encontra o mesmo produto quando você capturar a página dele
      const mudarFonte = e.fonte === "manual" && fonte !== "manual" && p.origem_id;
      const { error } = await supabase
        .from("produtos")
        .update({
          ...semFonte,
          ...(mudarFonte ? { fonte } : {}),
          ...(Object.keys(p.extras).length ? { dados_brutos: { ...(e.dados_brutos ?? {}), ...p.extras } } : {}),
          atualizado_em: new Date().toISOString(),
        })
        .eq("id", e.id);
      if (error) resultado.erros.push({ linha: p.linha, motivo: "não consegui atualizar" });
      else resultado.atualizados++;
    }),
  );

  if (criar.length) {
    const linhas = criar.map((p) => ({ ...p.dados, dados_brutos: { ...marca, ...p.extras } }));
    const { error } = await supabase.from("produtos").insert(linhas);
    if (!error) resultado.criados += criar.length;
    else {
      // algum produto deu problema: grava um por um para saber qual
      console.error("planilha: lote recusado, tentando um por um", error.message);
      for (const [i, p] of criar.entries()) {
        const { error: e } = await supabase.from("produtos").insert(linhas[i]);
        if (e) resultado.erros.push({ linha: p.linha, motivo: "não consegui gravar" });
        else resultado.criados++;
      }
    }
  }
  resultado.erros.sort((a, b) => a.linha - b.linha);
  return resultado;
}
