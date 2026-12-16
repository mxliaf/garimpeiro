import "server-only";
import { idsDoLink } from "@/lib/produto";

/**
 * Descobre qual produto da Shopee um link aponta. Aceita o link normal (…-i.<loja>.<item>),
 * o /product/<loja>/<item> e o link curto do botão "Compartilhar" (s.shopee.com.br/…),
 * que é aberto só até o primeiro redirecionamento, sem carregar a página da Shopee.
 */

// só endereços da Shopee são abertos (o texto colado pode trazer qualquer link)
const HOST_SHOPEE = /(^|\.)(shopee\.com\.br|shope\.ee|shp\.ee)$/i;

/** O primeiro link do texto colado (o "Compartilhar" do app manda uma frase junto). */
export function primeiroLink(texto: string): URL | null {
  const m = texto.match(/(?:https?:\/\/)?(?:[\w-]+\.)*(?:shopee\.com\.br|shope\.ee|shp\.ee)\/[^\s<>"']*/i);
  if (!m) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(m[0]) ? m[0] : `https://${m[0]}`);
    return HOST_SHOPEE.test(url.hostname) ? url : null;
  } catch {
    return null;
  }
}

export type ItemShopee = { itemId: string; shopId?: string };

export async function itemDoLink(texto: string): Promise<ItemShopee | { erro: string }> {
  const inicio = primeiroLink(texto);
  if (!inicio) return { erro: "Cole um link da Shopee (shopee.com.br ou s.shopee.com.br)." };
  let url = inicio;
  for (let salto = 0; salto < 5; salto++) {
    const ids = idsDoLink(url.toString());
    if (ids.origem_id) return { itemId: ids.origem_id, shopId: ids.loja_id };
    let r: Response;
    try {
      r = await fetch(url, {
        redirect: "manual",
        headers: { "User-Agent": "Mozilla/5.0" },
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      return { erro: "Não consegui abrir esse link agora. Tente de novo." };
    }
    await r.body?.cancel();
    const destino = r.headers.get("location");
    if (!destino) break;
    try {
      url = new URL(destino, url);
    } catch {
      break;
    }
    if (!HOST_SHOPEE.test(url.hostname)) break;
  }
  return { erro: "Esse link não leva a um produto da Shopee. Abra o produto no app, toque em Compartilhar e copie o link." };
}
