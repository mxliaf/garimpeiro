/**
 * Roda DENTRO da página aberta (injetada pelo popup com chrome.scripting).
 * Precisa ser uma função autocontida: não pode usar nada de fora dela.
 *
 * Estratégia:
 *  1. dados estruturados que as lojas publicam (JSON-LD de Produto e metatags og:)
 *  2. pistas do endereço (id do item e da loja)
 *  3. números visíveis na página (preço, vendidos, comissão, nota)
 *  4. sempre manda o texto da página; se o nome não for achado, o app pede ao Gemini para organizar.
 */
// eslint-disable-next-line no-unused-vars
function extrairProduto() {
  const host = location.hostname;
  const fonte = /shopee\./.test(host) ? "shopee" : /tiktok/.test(host) ? "tiktok" : "manual";
  const limpar = (t) => (t || "").replace(/\s+/g, " ").trim();
  const produto = { fonte, link_produto: location.href.split("#")[0] };

  // ---- 1. JSON-LD (schema.org/Product) ----
  const ld = [];
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const dado = JSON.parse(s.textContent);
      const fila = Array.isArray(dado) ? [...dado] : [dado];
      while (fila.length) {
        const item = fila.shift();
        if (!item || typeof item !== "object") continue;
        if (Array.isArray(item["@graph"])) fila.push(...item["@graph"]);
        const tipo = [].concat(item["@type"] || []);
        if (tipo.includes("Product")) ld.push(item);
      }
    } catch {
      /* JSON quebrado: ignora */
    }
  }
  const p = ld[0];
  if (p) {
    produto.titulo = limpar(p.name);
    produto.descricao = limpar(p.description).slice(0, 2000) || undefined;
    const img = [].concat(p.image || [])[0];
    produto.imagem_url = typeof img === "string" ? img : img?.url;
    const oferta = [].concat(p.offers || [])[0];
    if (oferta) {
      produto.preco = oferta.price ?? oferta.lowPrice;
      produto.preco_original = oferta.highPrice && oferta.highPrice !== oferta.lowPrice ? oferta.highPrice : undefined;
      produto.loja = limpar(oferta.seller?.name) || undefined;
    }
    if (p.aggregateRating) produto.avaliacao = p.aggregateRating.ratingValue;
    produto.loja ||= limpar(p.brand?.name || (typeof p.brand === "string" ? p.brand : "")) || undefined;
  }

  // ---- metatags og: ----
  const meta = (nome) =>
    document.querySelector(`meta[property="${nome}"], meta[name="${nome}"]`)?.getAttribute("content") || "";
  const tituloOg = limpar(meta("og:title")).replace(/\s*[|\-–]\s*(Shopee|TikTok)[^|]*$/i, "");
  const generico = /^(shopee|tiktok|tiktok shop|shopee brasil|afiliados?)\b/i;
  if (!produto.titulo && tituloOg && !generico.test(tituloOg)) produto.titulo = tituloOg;
  produto.imagem_url ||= meta("og:image") || undefined;
  produto.preco ??= meta("product:price:amount") || undefined;
  if (!produto.descricao) produto.descricao = limpar(meta("og:description")).slice(0, 2000) || undefined;

  // ---- 2. ids no endereço ----
  const url = location.href;
  let m;
  if (fonte === "shopee") {
    if ((m = url.match(/-i\.(\d+)\.(\d+)/)) || (m = url.match(/\/product\/(\d+)\/(\d+)/))) {
      produto.loja_id = m[1];
      produto.origem_id = m[2];
    } else if ((m = url.match(/[?&](?:item_?id|itemId)=(\d+)/i))) {
      produto.origem_id = m[1];
    }
  } else if (fonte === "tiktok") {
    if ((m = url.match(/product(?:_id)?[/=](\d{8,})/i)) || (m = url.match(/\/pdp\/[^/]*\/(\d{8,})/)) || (m = url.match(/\/(\d{12,})(?:[/?#]|$)/))) {
      produto.origem_id = m[1];
    }
  }

  // ---- 3. números visíveis ----
  const texto = document.body?.innerText || "";
  const achar = (re) => texto.match(re)?.[1];
  produto.preco ??= achar(/R\$\s?([\d.]+,\d{2})/);
  produto.vendas = achar(/([\d.,]+\s?mil|[\d.]+)\+?\s+vendid[oa]s?/i);
  produto.comissao_pct = achar(/comiss[ãa]o[^\d%]{0,40}([\d.,]+)\s?%/i);
  produto.comissao_valor = achar(/comiss[ãa]o[^R]{0,40}R\$\s?([\d.]+,\d{2})/i);
  produto.avaliacao ??= achar(/\b([0-5][.,]\d)\s*(?:\/\s*5|de 5|★|estrelas)/i);

  // se não veio de dados estruturados, o h1 só vale em página de produto (com id no endereço)
  if (!produto.titulo && produto.origem_id) {
    const h1 = limpar(document.querySelector("h1")?.innerText);
    if (h1 && h1.length > 6 && !generico.test(h1)) produto.titulo = h1;
  }

  // ---- 4. texto da página (para o Gemini, se precisar) ----
  produto.texto_capturado = texto.slice(0, 20000);

  // tira campos vazios (o app entende números e textos como "R$ 1.234,56" ou "3,3 mil")
  for (const [k, v] of Object.entries(produto)) {
    if (v === undefined || v === null || v === "") delete produto[k];
  }
  return produto;
}
