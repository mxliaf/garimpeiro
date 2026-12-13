/**
 * Roda DENTRO da página aberta (injetada pelo popup com chrome.scripting).
 * Precisa ser uma função autocontida: não pode usar nada de fora dela.
 *
 * Estratégia:
 *  1. dados estruturados que as lojas publicam (JSON-LD de Produto e metatags og:)
 *  2. pistas do endereço (id do item e da loja)
 *  3. números visíveis na página (preço, vendidos, comissão, nota)
 *  4. sempre manda o texto da página; se o nome não for achado, o app pede ao Gemini para organizar.
 *  5. fotos da galeria, variações (cores com a foto de cada uma), detalhes e descrição completa.
 *
 * Só LÊ o que já está carregado na página que você abriu: não clica, não rola a página
 * e não faz nenhum pedido à loja. Para a loja, é você olhando a página, como sempre.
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
    // descrição completa, mantendo as quebras de linha (material, medidas e o que vem costumam estar aqui)
    produto.descricao =
      String(p.description || "")
        .replace(/[ \t]+/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
        .slice(0, 10000) || undefined;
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

  // ---- 5. fotos, variações e detalhes ----
  // endereço da foto em tamanho cheio: na Shopee, tira "_tn" (miniatura) e "@resize_..." do fim
  const fotoCheia = (u) => (u || "").replace(/@resize[^/?#]*$/, "").replace(/_tn$/, "").replace(/\.webp$/, "");
  const ehFotoDaLoja = (u) => /susercontent\.com\/file\/|ibyteimg\.com|tiktokcdn/.test(u || "") && !/_cover$/.test(fotoCheia(u));
  const fotos = [];
  const legendas = {};
  const juntar = (u, legenda) => {
    const cheia = fotoCheia(u);
    if (!ehFotoDaLoja(cheia) || !/^https:\/\//.test(cheia)) return;
    if (!fotos.includes(cheia)) fotos.push(cheia);
    if (legenda && !legendas[cheia]) legendas[cheia] = legenda;
  };
  const ldImagens = p ? [].concat(p.image || []).map((i) => (typeof i === "string" ? i : i?.url)) : [];
  ldImagens.forEach((u) => juntar(u));

  // galeria: a foto grande do topo e as miniaturas ao lado dela (fotos dentro de links são de outros produtos)
  const imgsLoja = [...document.querySelectorAll("img")].filter(
    (i) => ehFotoDaLoja(i.currentSrc || i.src) && !i.closest("a[href]"),
  );
  const tamanho = (i) => i.getBoundingClientRect();
  const principal = imgsLoja
    .filter((i) => tamanho(i).top + scrollY < 1200)
    .sort((a, b) => tamanho(b).width * tamanho(b).height - tamanho(a).width * tamanho(a).height)[0];
  if (principal) {
    juntar(principal.currentSrc || principal.src);
    let caixa = principal.parentElement;
    for (let nivel = 0; caixa && nivel < 8; nivel++, caixa = caixa.parentElement) {
      const minis = [...caixa.querySelectorAll("img")].filter((i) => {
        const r = tamanho(i);
        return ehFotoDaLoja(i.currentSrc || i.src) && !i.closest("a[href]") && r.width >= 40 && r.width <= 160;
      });
      if (minis.length >= 2) {
        minis.forEach((i) => juntar(i.currentSrc || i.src));
        break;
      }
    }
  }

  // variações: cada grupo (Cor, Tamanho…) é um título com botões de opção; algumas opções têm foto
  const variacoes = [];
  for (const titulo of document.querySelectorAll("h2, h3, label")) {
    const grupo = limpar(titulo.textContent);
    if (!grupo || grupo.length > 30 || /quantidade|cupo|cart[aã]o|envi|frete|parcel/i.test(grupo)) continue;
    const botoes = [...(titulo.parentElement?.querySelectorAll("button[aria-label]") || [])].filter(
      (b) => !/quantidade|share|compartilh|favorit/i.test(b.getAttribute("aria-label")),
    );
    if (!botoes.length || botoes.length > 80) continue;
    const opcoes = [];
    for (const b of botoes) {
      const nome = limpar(b.getAttribute("aria-label"));
      if (!nome || nome.length > 60) continue;
      const img = b.querySelector("img");
      const foto = img ? fotoCheia(img.currentSrc || img.src) : undefined;
      if (foto) juntar(foto, `${grupo}: ${nome}`);
      opcoes.push(foto && ehFotoDaLoja(foto) ? { nome, foto } : { nome });
    }
    if (opcoes.length && !variacoes.some((v) => v.grupo === grupo)) variacoes.push({ grupo, opcoes });
  }

  // detalhes ("Detalhes do produto" na Shopee): só aparecem depois que você rola a página até eles
  const especificacoes = [];
  const tituloDetalhes = [...document.querySelectorAll("h2, h3")].find((h) => /detalhes do produto|especifica/i.test(h.textContent));
  if (tituloDetalhes) {
    for (const rotulo of tituloDetalhes.parentElement.querySelectorAll("h3, label")) {
      const nome = limpar(rotulo.textContent);
      const valor = limpar(rotulo.nextElementSibling?.innerText);
      if (!nome || !valor || nome.length > 40 || valor.length > 200) continue;
      if (/^(categoria|estoque|envio de)/i.test(nome)) continue;
      especificacoes.push({ nome, valor });
    }
  }

  if (fotos.length) produto.fotos = fotos.slice(0, 20);
  if (Object.keys(legendas).length) produto.legendas_fotos = legendas;
  if (variacoes.length) produto.variacoes = variacoes.slice(0, 6);
  if (especificacoes.length) produto.especificacoes = especificacoes.slice(0, 40);

  // ---- 4. texto da página (para o Gemini, se precisar) ----
  produto.texto_capturado = texto.slice(0, 20000);

  // tira campos vazios (o app entende números e textos como "R$ 1.234,56" ou "3,3 mil")
  for (const [k, v] of Object.entries(produto)) {
    if (v === undefined || v === null || v === "") delete produto[k];
  }
  return produto;
}
