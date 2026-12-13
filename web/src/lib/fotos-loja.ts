import "server-only";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { MAX_FOTOS } from "@/lib/estudio/ficha";

/**
 * Guarda no espaço "fotos" do Supabase as fotos do anúncio que a extensão achou na página.
 * Baixa do servidor de imagens da loja (sem a sua conta: só os arquivos públicos das fotos)
 * e lembra quais já guardou, para não baixar de novo nem trazer de volta uma foto que você tirou.
 */

const PASTA = "fotos";
const TIPOS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const LIMITE = 2_000_000; // o mesmo do espaço "fotos"

type Brutos = Record<string, unknown>;

async function baixar(url: string): Promise<{ bytes: Buffer; tipo: string } | null> {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(10_000), redirect: "follow" });
    const tipo = r.headers.get("content-type")?.split(";")[0].trim() ?? "";
    if (!r.ok || !TIPOS[tipo]) return null;
    const bytes = Buffer.from(await r.arrayBuffer());
    return bytes.length > 0 && bytes.length <= LIMITE ? { bytes, tipo } : null;
  } catch {
    return null;
  }
}

export async function guardarFotosDaLoja(
  banco: SupabaseClient,
  produtoId: string,
  urls: string[],
  legendasLoja: Record<string, string> = {},
): Promise<{ novas: number; total: number }> {
  const { data: p } = await banco.from("produtos").select("imagem_url, dados_brutos").eq("id", produtoId).maybeSingle();
  if (!p) return { novas: 0, total: 0 };
  const brutos = ((p.dados_brutos as Brutos) ?? {}) as Brutos;
  const jaVistas = { ...((brutos.fotos_loja as Record<string, string>) ?? {}) };
  const enviadas = Array.isArray(brutos.fotos) ? [...(brutos.fotos as string[])] : [];
  const legendas = { ...((brutos.legendas_fotos as Record<string, string>) ?? {}) };
  const nossa = (u: string | null) => Boolean(u && u.includes(`/storage/v1/object/public/${PASTA}/`));

  const fila = urls.filter((u) => u.startsWith("https://") && !(u in jaVistas));
  const armazenamento = banco.storage.from(PASTA);
  let novas = 0;
  let primeiraDaGaleria: string | null = null;

  // de 3 em 3, na ordem da página (galeria primeiro, depois as fotos das variações)
  for (let i = 0; i < fila.length && enviadas.length < MAX_FOTOS; i += 3) {
    const lote = fila.slice(i, i + Math.min(3, MAX_FOTOS - enviadas.length));
    const baixadas = await Promise.all(lote.map(baixar));
    for (const [j, arquivo] of baixadas.entries()) {
      const origem = lote[j];
      if (!arquivo) continue;
      const nome = createHash("sha1").update(origem).digest("hex").slice(0, 16);
      const caminho = `produtos/${produtoId}/loja-${nome}.${TIPOS[arquivo.tipo]}`;
      const { error } = await armazenamento.upload(caminho, arquivo.bytes, { contentType: arquivo.tipo, upsert: true });
      if (error) continue;
      const url = armazenamento.getPublicUrl(caminho).data.publicUrl;
      jaVistas[origem] = url;
      if (!enviadas.includes(url)) enviadas.push(url);
      if (legendasLoja[origem]) legendas[url] = legendasLoja[origem].slice(0, 120);
      else primeiraDaGaleria ??= url;
      novas++;
    }
  }
  if (!novas) return { novas: 0, total: enviadas.length };

  // capa: a primeira foto da galeria, a menos que você já tenha escolhido uma das suas
  const capa = nossa(p.imagem_url) ? p.imagem_url : (primeiraDaGaleria ?? enviadas[0]);
  await banco
    .from("produtos")
    .update({ imagem_url: capa, dados_brutos: { ...brutos, fotos: enviadas, fotos_loja: jaVistas, legendas_fotos: legendas } })
    .eq("id", produtoId);
  return { novas, total: enviadas.length };
}
