/* global extrairProduto */
const $ = (id) => document.getElementById(id);

async function lerConfig() {
  const { appUrl = "", token = "" } = await chrome.storage.local.get(["appUrl", "token"]);
  return { appUrl, token };
}

function mostrar(tela) {
  $("tela-captura").hidden = tela !== "captura";
  $("tela-config").hidden = tela !== "config";
  $("abrir-config").hidden = tela !== "captura";
}

function avisar(el, texto, tipo, link) {
  el.className = tipo;
  el.textContent = texto;
  if (link) {
    el.append(" ");
    const a = document.createElement("a");
    a.href = link;
    a.target = "_blank";
    a.textContent = "Abrir no app";
    el.append(a);
  }
}

async function abaAtual() {
  const [aba] = await chrome.tabs.query({ active: true, currentWindow: true });
  return aba;
}

async function iniciar() {
  const { appUrl, token } = await lerConfig();
  $("app-url").value = appUrl;
  $("token").value = token;
  if (!appUrl || !token) return mostrar("config");

  mostrar("captura");
  const aba = await abaAtual();
  const host = aba?.url ? new URL(aba.url).hostname : "";
  const loja = /shopee\./.test(host) ? "Shopee" : /tiktok/.test(host) ? "TikTok Shop" : null;
  $("pagina").textContent = loja
    ? `${loja}: ${aba.title || host}`
    : "Esta página não é da Shopee nem do TikTok Shop. Dá para capturar mesmo assim (entra como manual).";
}

$("abrir-config").addEventListener("click", () => mostrar("config"));

$("tela-config").addEventListener("submit", async (e) => {
  e.preventDefault();
  let appUrl;
  try {
    const u = new URL($("app-url").value.trim());
    if (!/^https?:$/.test(u.protocol)) throw new Error();
    appUrl = u.origin;
  } catch {
    return avisar($("status-config"), "Endereço inválido. Ex.: https://seu-app.vercel.app", "erro");
  }
  const token = $("token").value.trim();
  if (token.length < 32) return avisar($("status-config"), "O token tem pelo menos 32 caracteres.", "erro");
  await chrome.storage.local.set({ appUrl, token });
  avisar($("status-config"), "Salvo!", "ok");
  setTimeout(iniciar, 500);
});

$("capturar").addEventListener("click", async () => {
  const botao = $("capturar");
  const status = $("status");
  botao.disabled = true;
  avisar(status, "Lendo a página…", "");
  try {
    const aba = await abaAtual();
    if (!aba?.id || !/^https?:/.test(aba.url || "")) throw new Error("Abra a página de um produto antes de capturar.");
    const [{ result: produto } = {}] = await chrome.scripting.executeScript({
      target: { tabId: aba.id },
      func: extrairProduto,
    });
    if (!produto) throw new Error("Não consegui ler esta página.");

    avisar(status, produto.titulo ? "Enviando…" : "Enviando… (a IA vai organizar os dados)", "");
    const { appUrl, token } = await lerConfig();
    const resposta = await fetch(`${appUrl}/api/capture`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(produto),
    });
    const corpo = await resposta.json().catch(() => ({}));
    if (resposta.status === 401) throw new Error("Token recusado. Confira em Configurar.");
    if (!resposta.ok || !corpo.ok) throw new Error(corpo.erro || `O app respondeu ${resposta.status}.`);
    const partes = [corpo.atualizado ? "Produto atualizado!" : "Enviado com sucesso!"];
    if (corpo.titulo) partes.push(`“${corpo.titulo.slice(0, 60)}”`);
    if (corpo.fotos) partes.push(`${corpo.fotos} ${corpo.fotos === 1 ? "foto" : "fotos"}${corpo.fotos_novas ? ` (${corpo.fotos_novas} novas)` : ""}.`);
    if (corpo.variacoes) partes.push("Variações salvas.");
    if (corpo.detalhes) partes.push("Detalhes salvos.");
    else if (produto.fonte === "shopee") partes.push("Dica: role a página até “Detalhes do produto” e capture de novo para trazer material e medidas.");
    avisar(status, partes.join(" "), "ok", appUrl + corpo.url);
  } catch (erro) {
    const msg = erro instanceof TypeError ? "Não consegui falar com o app. Confira o endereço em Configurar." : erro.message;
    avisar(status, msg, "erro");
  } finally {
    botao.disabled = false;
  }
});

iniciar();
