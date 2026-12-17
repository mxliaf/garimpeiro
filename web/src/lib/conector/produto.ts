import "server-only";
import sharp from "sharp";
import { detalhesDoProduto, fichaDe, fotosDoProduto, legendasDe } from "@/lib/estudio/ficha";
import { idsDoLink } from "@/lib/produto";
import { produtoParaReserva } from "@/lib/reserva";
import { ofertaDoItem, temApiShopee } from "@/lib/shopee/api";
import { acharExistente } from "@/lib/shopee/executar";
import { nichoDe, ofertaParaProduto } from "@/lib/shopee/garimpo";
import { itemDoLink } from "@/lib/shopee/link";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * O que o Garimpeiro reserva (artefato no Claude) lê daqui: só consulta, nunca grava.
 * Produto que já está no app vem com tudo que foi capturado; link novo vem com o que a API de Afiliados dá.
 */

/** Erro com mensagem para a usuária (os outros viram um aviso genérico). */
export class Aviso extends Error {}

const FOTOS_NO_RESERVA = 6;
const LIMITE_FOTO = 8 * 1024 * 1024;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

type Achado = {
  ref: string;
  nome: string;
  texto: string;
  fotos: string[];
  legendas: Record<string, string>;
  no_garimpeiro: boolean;
  tem_descricao: boolean;
};

async function doApp(id: string): Promise<Achado | null> {
  const { data: p, error } = await supabaseAdmin()
    .from("produtos")
    .select("id, titulo, descricao, loja, nicho, vendas, avaliacao, imagem_url, dados_brutos")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!p) return null;
  return {
    ref: `app:${p.id}`,
    ...produtoParaReserva({ ...p, detalhes: detalhesDoProduto(p.dados_brutos) }, fichaDe(p.dados_brutos)),
    fotos: fotosDoProduto(p.imagem_url, p.dados_brutos).slice(0, FOTOS_NO_RESERVA),
    legendas: legendasDe(p.dados_brutos),
    no_garimpeiro: true,
    tem_descricao: Boolean(p.descricao?.trim()),
  };
}

async function daShopee(itemId: string): Promise<Achado> {
  if (!temApiShopee()) throw new Aviso("A API da Shopee não está configurada no Garimpeiro.");
  const oferta = await ofertaDoItem(itemId);
  if (!oferta) throw new Aviso("A Shopee não tem oferta de afiliado para esse produto, ou o anúncio saiu do ar.");
  const p = ofertaParaProduto(oferta);
  return {
    ref: `shopee:${itemId}`,
    ...produtoParaReserva({
      titulo: p.titulo,
      descricao: null,
      loja: p.loja,
      nicho: nichoDe("", p.titulo),
      vendas: p.vendas_api,
      avaliacao: p.avaliacao,
    }),
    fotos: fotosDoProduto(p.imagem_url, null),
    legendas: {},
    no_garimpeiro: false,
    tem_descricao: false,
  };
}

async function achar(texto: string): Promise<Achado> {
  const t = texto.trim().slice(0, 3000);
  const ref = t.match(/^(app|shopee):([\w-]+)$/);
  const id = (ref?.[1] === "app" && ref[2].match(UUID)?.[0]) || t.match(new RegExp(`/produtos/(${UUID.source})`, "i"))?.[1];
  if (id) {
    const p = await doApp(id);
    if (!p) throw new Aviso("Esse produto não está mais no Garimpeiro.");
    return p;
  }
  if (ref?.[1] === "shopee") return daShopee(ref[2]);

  const ids = idsDoLink(t);
  if (ids.fonte === "tiktok") {
    const { data } = ids.origem_id
      ? await supabaseAdmin().from("produtos").select("id").eq("fonte", "tiktok").eq("origem_id", ids.origem_id).limit(1)
      : { data: null };
    const p = data?.[0] ? await doApp(data[0].id) : null;
    if (!p) throw new Aviso("O TikTok Shop não deixa buscar pelo link. Capture o produto com a extensão e tente de novo.");
    return p;
  }

  const item = await itemDoLink(t);
  if ("erro" in item) throw new Aviso(item.erro);
  const salvo = await acharExistente(supabaseAdmin(), item.itemId);
  return (salvo && (await doApp(salvo.id))) || daShopee(item.itemId);
}

export async function buscarProduto(link: string) {
  const { fotos, legendas, ...p } = await achar(link);
  return { ...p, fotos: fotos.map((u, i) => ({ numero: i + 1, legenda: legendas[u] ?? "" })) };
}

/** Uma foto por chamada, reduzida: a resposta do conector tem limite de tamanho. */
export async function fotoDoProduto(ref: string, numero: number): Promise<{ data: string; mimeType: string }> {
  if (!/^(app|shopee):[\w-]+$/.test(ref)) throw new Aviso("Busque o produto de novo.");
  const url = (await achar(ref)).fotos[numero - 1];
  if (!url) throw new Aviso("Essa foto não existe mais.");
  const r = await fetch(url, { signal: AbortSignal.timeout(10_000), cache: "no-store" });
  if (!r.ok || !r.headers.get("content-type")?.startsWith("image/")) throw new Aviso("Não consegui abrir essa foto.");
  const bytes = Buffer.from(await r.arrayBuffer());
  if (!bytes.length || bytes.length > LIMITE_FOTO) throw new Aviso("Essa foto é grande demais.");
  const jpg = await sharp(bytes)
    .rotate()
    .resize(1024, 1024, { fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#fff" })
    .jpeg({ quality: 80 })
    .toBuffer();
  return { data: jpg.toString("base64"), mimeType: "image/jpeg" };
}
