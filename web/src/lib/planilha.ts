/**
 * Leitura de planilhas no navegador (tela Adicionar → Planilha).
 * CSV/TSV com papaparse; Excel (.xlsx) abrindo o arquivo (é um zip de XMLs) com fflate.
 */
import { unzipSync, strFromU8 } from "fflate";
import Papa from "papaparse";

export type Celula = string | number | null;
export type Tabela = Celula[][];
/** Link escondido atrás do texto da célula (hyperlink do Excel, link colado do Google/Claude), por "linha:coluna". */
export type Links = Record<string, string>;
export type Planilha = { tabela: Tabela; links: Links };

export const CAMPOS = {
  titulo: "Nome do produto",
  preco: "Preço",
  preco_original: "Preço sem desconto",
  comissao_pct: "Comissão (%)",
  comissao_valor: "Comissão (R$)",
  vendas: "Vendidos",
  avaliacao: "Nota",
  loja: "Loja",
  nicho: "Nicho / categoria",
  link_produto: "Link do produto",
  link_afiliado: "Link de afiliado",
  link_oferta: "Link da oferta (portal de afiliados)",
  imagem_url: "Link da foto",
  fonte: "Plataforma",
  ideia_video: "Ideia de vídeo",
  descricao: "Descrição / observação",
} as const;
export type Campo = keyof typeof CAMPOS;
export type Mapa = Partial<Record<Campo, number>>;

/** Campos que guardam um endereço: vêm do link da célula (ou do texto, se o texto já for um link). */
export const CAMPOS_LINK = ["link_produto", "link_afiliado", "link_oferta", "imagem_url"] as const satisfies readonly Campo[];
type CampoLink = (typeof CAMPOS_LINK)[number];
const ehCampoLink = (c: Campo): c is CampoLink => (CAMPOS_LINK as readonly Campo[]).includes(c);

const chave = (linha: number, coluna: number) => `${linha}:${coluna}`;

/** "[Sandália com fivela](https://...)" → texto e link (é assim que algumas planilhas copiam e exportam). */
const MARKDOWN = /^\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)$/;

/** Separa links em Markdown das células de texto, guardando o endereço em `links`. */
function tirarMarkdown({ tabela, links }: Planilha): Planilha {
  const novos: Links = { ...links };
  const limpa = tabela.map((linha, i) =>
    linha.map((c, j) => {
      if (typeof c !== "string") return c;
      const m = c.match(MARKDOWN);
      if (!m) return c;
      novos[chave(i, j)] ??= m[2];
      return m[1].trim() || m[2];
    }),
  );
  return { tabela: limpa, links: novos };
}

// ---------- leitura ----------

export async function lerPlanilha(arquivo: File): Promise<Planilha> {
  const nome = arquivo.name.toLowerCase();
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  if (nome.endsWith(".xlsx") || nome.endsWith(".xlsm")) return tirarMarkdown(lerXlsx(bytes));
  if (nome.endsWith(".xls") || nome.endsWith(".ods") || nome.endsWith(".numbers")) {
    throw new Error("Esse formato não dá para ler. No Excel ou no Google Planilhas, salve como .xlsx ou .csv.");
  }
  return tirarMarkdown({ tabela: lerCsv(decodificar(bytes)), links: {} });
}

/**
 * Células copiadas de uma planilha (Ctrl+C no Google Planilhas, Excel ou Claude) e coladas no app.
 * O HTML da área de transferência traz os links de verdade; o texto puro é o plano B.
 */
export function lerColado(html: string, texto: string): Planilha {
  if (html.trim()) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    const tabelaHtml = doc.querySelector("table");
    if (tabelaHtml) {
      const tabela: Tabela = [];
      const links: Links = {};
      const ocupadas = new Set<string>();
      Array.from(tabelaHtml.querySelectorAll("tr")).forEach((tr, i) => {
        const linha: Celula[] = tabela[i] ?? [];
        let j = 0;
        for (const td of Array.from(tr.querySelectorAll("td, th"))) {
          while (ocupadas.has(chave(i, j))) j++;
          const a = td.querySelector("a[href]");
          const href = a?.getAttribute("href") ?? "";
          if (/^https?:\/\//i.test(href)) links[chave(i, j)] = href;
          const t = (td.textContent ?? "").replace(/\s+/g, " ").trim();
          linha[j] = t || null;
          // células mescladas ocupam mais de um lugar
          const larg = Number(td.getAttribute("colspan") ?? 1) || 1;
          const alt = Number(td.getAttribute("rowspan") ?? 1) || 1;
          for (let di = 0; di < alt; di++) for (let dj = 0; dj < larg; dj++) if (di || dj) ocupadas.add(chave(i + di, j + dj));
          j += larg;
        }
        tabela[i] = Array.from(linha, (x) => x ?? null);
      });
      if (tabela.length) return tirarMarkdown({ tabela: aparar(tabela), links });
    }
  }
  return tirarMarkdown({ tabela: lerCsv(texto), links: {} });
}

/** CSV exportado pelo Excel em português costuma vir em Windows-1252 e separado por ";". */
function decodificar(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^﻿/, "");
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

function lerCsv(texto: string): Tabela {
  // o separador sai da primeira linha com texto (os nomes das colunas), não do meio dos dados:
  // em "R$ 12,90" a vírgula é decimal, e é por isso que o Excel em português salva com ";"
  const primeira = texto.split(/\r?\n/).find((l) => l.trim()) ?? "";
  const separador = ["\t", ";", ",", "|"]
    .map((s) => ({ s, n: primeira.split(s).length - 1 }))
    .sort((a, b) => b.n - a.n)[0];
  const r = Papa.parse<string[]>(texto, { skipEmptyLines: false, delimiter: separador.n > 0 ? separador.s : "," });
  return aparar(r.data.map((linha) => linha.map((c) => (c ?? "").trim() || null)));
}

function colunaDe(ref: string): number {
  const letras = ref.match(/^[A-Z]+/)?.[0] ?? "A";
  return [...letras].reduce((n, l) => n * 26 + (l.charCodeAt(0) - 64), 0) - 1;
}

function xml(texto: string) {
  return new DOMParser().parseFromString(texto, "application/xml");
}

function lerXlsx(bytes: Uint8Array): Planilha {
  let arquivos: Record<string, Uint8Array>;
  try {
    arquivos = unzipSync(bytes, {
      filter: (f) => f.name.startsWith("xl/") && (f.name.endsWith(".xml") || f.name.endsWith(".rels")) && f.originalSize < 50_000_000,
    });
  } catch {
    throw new Error("Não consegui abrir esse Excel. Tente salvar de novo como .xlsx ou .csv.");
  }
  const ler = (caminho: string) => (arquivos[caminho] ? xml(strFromU8(arquivos[caminho])) : null);

  // primeira aba da pasta de trabalho
  const pasta = ler("xl/workbook.xml");
  const rels = ler("xl/_rels/workbook.xml.rels");
  const primeira = pasta?.getElementsByTagName("sheet")[0];
  const rid = primeira?.getAttribute("r:id");
  let alvo = "worksheets/sheet1.xml";
  for (const r of Array.from(rels?.getElementsByTagName("Relationship") ?? [])) {
    if (r.getAttribute("Id") === rid) alvo = (r.getAttribute("Target") ?? alvo).replace(/^\/?xl\//, "");
  }
  const caminhoAba = `xl/${alvo}`;
  const aba = ler(caminhoAba);
  if (!aba) throw new Error("A planilha está vazia ou não tem abas.");

  const textos = Array.from(ler("xl/sharedStrings.xml")?.getElementsByTagName("si") ?? []).map((si) =>
    Array.from(si.getElementsByTagName("t")).map((t) => t.textContent ?? "").join(""),
  );

  // links clicáveis (célula mostra "ver produto", mas o link de verdade fica no hyperlink)
  const relsAba = ler(caminhoAba.replace(/worksheets\/(.+)$/, "worksheets/_rels/$1.rels"));
  const destinos = new Map<string, string>();
  for (const r of Array.from(relsAba?.getElementsByTagName("Relationship") ?? [])) {
    destinos.set(r.getAttribute("Id") ?? "", r.getAttribute("Target") ?? "");
  }
  const links = new Map<string, string>();
  for (const h of Array.from(aba.getElementsByTagName("hyperlink"))) {
    const url = destinos.get(h.getAttribute("r:id") ?? "");
    if (url) links.set(h.getAttribute("ref") ?? "", url);
  }

  const tabela: Tabela = [];
  const linksPorCelula: Links = {};
  for (const linha of Array.from(aba.getElementsByTagName("row"))) {
    const n = Number(linha.getAttribute("r") ?? tabela.length + 1) - 1;
    const celulas: Celula[] = [];
    for (const c of Array.from(linha.getElementsByTagName("c"))) {
      const ref = c.getAttribute("r") ?? "";
      const tipo = c.getAttribute("t");
      const v = c.getElementsByTagName("v")[0]?.textContent ?? null;
      let valor: Celula = null;
      if (tipo === "s" && v !== null) valor = textos[Number(v)] ?? null;
      else if (tipo === "inlineStr") valor = Array.from(c.getElementsByTagName("t")).map((t) => t.textContent ?? "").join("");
      else if (tipo === "str" || tipo === "e") valor = v;
      else if (tipo === "b") valor = v === "1" ? "sim" : "não";
      else if (v !== null && v !== "") valor = Number.isFinite(Number(v)) ? Number(v) : v;
      // o Google Planilhas exporta links como fórmula: =HYPERLINK("https://..."; "Abrir")
      const formula = c.getElementsByTagName("f")[0]?.textContent ?? "";
      const link = links.get(ref) ?? formula.match(/HYPERLINK\(\s*"(https?:\/\/[^"]+)"/i)?.[1];
      if (link) linksPorCelula[chave(n, colunaDe(ref))] = link;
      celulas[colunaDe(ref)] = typeof valor === "string" ? valor.trim() || null : valor;
    }
    tabela[n] = Array.from(celulas, (x) => x ?? null);
  }
  return { tabela: aparar(Array.from(tabela, (l) => l ?? [])), links: linksPorCelula };
}

const vazia = (l: Celula[] | undefined) => !l || l.every((c) => c === null || c === "");

/** Tira só as linhas vazias do fim: as do meio ficam, para o número da linha bater com o Excel. */
function aparar(tabela: Tabela): Tabela {
  let fim = tabela.length;
  while (fim > 0 && vazia(tabela[fim - 1])) fim--;
  return tabela.slice(0, fim);
}

// ---------- reconhecer colunas ----------

const normalizar = (t: Celula) =>
  String(t ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

// Pontos de cada coluna para cada campo, pelo nome da coluna. `nao` tira o campo de vez.
// Exemplo real: "Chance de venda (1-10)" não é Vendidos, "Ganho por venda (R$)" é a comissão em reais,
// "Afiliados" é quantos afiliados vendem (não é link) e "Comissão total" vale mais que "Comissão extra".
type Regra = { campo: Exclude<Campo, CampoLink>; sim: RegExp; pontos: number; nao?: RegExp };
const REGRAS: Regra[] = [
  { campo: "titulo", sim: /^(nome|produto|titulo|title|name|product|item)\b/, pontos: 6 },
  { campo: "titulo", sim: /nome|produto|titulo|title|name|product/, pontos: 3, nao: /link|url|foto|imag|categ|nicho|loja|id\b/ },
  { campo: "comissao_valor", sim: /(comissao|commission).*(r\$|valor|reais)|(r\$|valor).*(comissao|commission)|ganho|lucro|ganha/, pontos: 6 },
  { campo: "comissao_pct", sim: /comissao|commission|taxa/, pontos: 4, nao: /r\$|valor|reais|ganh/ },
  { campo: "comissao_pct", sim: /(comissao|commission).*total|total.*(comissao|commission)/, pontos: 6 },
  { campo: "preco_original", sim: /preco.*(original|antigo|cheio|sem desconto)|^de$|original/, pontos: 6 },
  { campo: "preco", sim: /preco|price|^valor$/, pontos: 4, nao: /comiss|ganh/ },
  { campo: "vendas", sim: /^vend(a|as|idos?)\b|vendid|sold|sales|pedidos/, pontos: 5, nao: /chance|ganh|por venda|preco|comiss/ },
  { campo: "avaliacao", sim: /avalia|^nota\b|rating|estrela/, pontos: 5 },
  { campo: "loja", sim: /loja|vendedor|shop\b|seller|store/, pontos: 4, nao: /link|abrir|url/ },
  { campo: "nicho", sim: /nicho/, pontos: 6 },
  { campo: "nicho", sim: /categoria|category/, pontos: 4 },
  { campo: "fonte", sim: /plataforma|origem|fonte|marketplace|^site$/, pontos: 4 },
  { campo: "ideia_video", sim: /ideia|roteiro|gancho|hook|cena|^video$/, pontos: 5, nao: /comiss|link|url/ },
  { campo: "descricao", sim: /descri|observ|^obs|anota/, pontos: 4 },
];

/** Quais colunas são quais, olhando só os nomes de uma linha de cabeçalho (sem os campos de link). */
function mapearNomes(cabecalho: Celula[]): Mapa {
  const candidatos: { campo: Regra["campo"]; col: number; pontos: number }[] = [];
  cabecalho.forEach((celula, col) => {
    const nome = normalizar(celula);
    if (!nome || typeof celula === "number") return;
    const melhor = new Map<Regra["campo"], number>();
    for (const r of REGRAS) {
      if (!r.sim.test(nome)) continue;
      if (r.nao?.test(nome)) {
        melhor.set(r.campo, -1);
        continue;
      }
      if ((melhor.get(r.campo) ?? 0) >= 0) melhor.set(r.campo, Math.max(melhor.get(r.campo) ?? 0, r.pontos));
    }
    for (const [campo, pontos] of melhor) if (pontos > 0) candidatos.push({ campo, col, pontos });
  });
  // os acertos mais fortes primeiro; cada coluna vira um campo só, e cada campo uma coluna
  candidatos.sort((a, b) => b.pontos - a.pontos || a.col - b.col);
  const mapa: Mapa = {};
  const usadas = new Set<number>();
  for (const c of candidatos) {
    if (mapa[c.campo] !== undefined || usadas.has(c.col)) continue;
    mapa[c.campo] = c.col;
    usadas.add(c.col);
  }
  return mapa;
}

type TipoLink = CampoLink | "outro";

/** Que tipo de endereço é este link. */
export function tipoDeLink(url: string): TipoLink {
  const u = url.toLowerCase();
  if (/\.(jpe?g|png|webp|gif|avif)(\?|#|$)|susercontent\.com|cf\.shopee|\/file\/|ibyteimg|tiktokcdn/.test(u)) return "imagem_url";
  if (/affiliate\.shopee\.[^/]+\/offer|affiliate\.tiktok/.test(u)) return "link_oferta";
  if (/s\.shopee\.|shope\.ee|\/an_redir|vm\.tiktok|vt\.tiktok|mercadolivre\.com\/sec|amzn\.to/.test(u)) return "link_afiliado";
  if (/shopee\.[^/]+\/(product\/|.*-i\.\d+\.\d+)|tiktok\.com\/.*(product|pdp)|shop\.tiktok|mercadoli[vb]re\.|amazon\./.test(u)) return "link_produto";
  return "outro";
}

const ehUrl = (v: Celula): v is string => typeof v === "string" && /^https?:\/\/\S+$/i.test(v.trim());

/** O endereço de uma célula: o link por trás do texto ou o próprio texto, se já for um link. */
export function enderecoDe(p: Planilha, linha: number, coluna: number): string | undefined {
  const v = p.tabela[linha]?.[coluna];
  return p.links[chave(linha, coluna)] ?? (ehUrl(v) ? v.trim() : undefined);
}

/**
 * Quais colunas são quais: os nomes decidem os campos de texto e número;
 * os links que existem de verdade nas células decidem os campos de link
 * (uma coluna "Afiliados" só com números não vira "link de afiliado", e
 * "Abrir na Shopee" com link de produto vira "link do produto").
 */
export function mapear(p: Planilha, cabecalho: number): Mapa {
  const nomes = p.tabela[cabecalho] ?? [];
  const mapa = mapearNomes(nomes);
  const fim = Math.min(p.tabela.length, cabecalho + 31);
  const colunas = Math.max(0, ...p.tabela.slice(cabecalho, fim).map((l) => l?.length ?? 0));

  const achados: { campo: CampoLink; col: number; pontos: number }[] = [];
  for (let col = 0; col < colunas; col++) {
    const contagem = new Map<TipoLink, number>();
    let preenchidas = 0;
    for (let i = cabecalho + 1; i < fim; i++) {
      const v = p.tabela[i]?.[col];
      if (v === null || v === undefined || v === "") continue;
      preenchidas++;
      const url = enderecoDe(p, i, col);
      if (url) contagem.set(tipoDeLink(url), (contagem.get(tipoDeLink(url)) ?? 0) + 1);
    }
    const total = [...contagem.values()].reduce((a, b) => a + b, 0);
    if (!total || total < preenchidas / 2) continue;
    const nome = normalizar(nomes[col]);
    const [maisComum, n] = [...contagem.entries()].sort((a, b) => b[1] - a[1])[0];
    let tipo = maisComum;
    if (tipo === "outro") {
      // endereço que não reconheço: o nome da coluna decide
      tipo = /foto|imag|image|img|thumb/.test(nome) ? "imagem_url" : /afiliad|affiliate/.test(nome) ? "link_afiliado" : "link_produto";
    }
    const pistaNoNome =
      (tipo === "imagem_url" && /foto|imag|image|img|thumb/.test(nome)) ||
      (tipo === "link_afiliado" && /afiliad|affiliate/.test(nome)) ||
      (tipo === "link_produto" && /link|url|abrir|produto|anuncio|shopee|loja/.test(nome)) ||
      (tipo === "link_oferta" && /oferta|offer/.test(nome));
    achados.push({ campo: tipo, col, pontos: n / preenchidas + (pistaNoNome ? 1 : 0) + (mapa.titulo === col ? 0 : 0.5) });
  }
  achados.sort((a, b) => b.pontos - a.pontos);
  for (const a of achados) if (mapa[a.campo] === undefined) mapa[a.campo] = a.col;
  return mapa;
}

/** Acha a linha de cabeçalho (entre as 10 primeiras) e quais colunas são quais. */
export function reconhecer(p: Planilha): { cabecalho: number; mapa: Mapa } {
  let melhor = { cabecalho: 0, pontos: -1 };
  for (let i = 0; i < Math.min(10, p.tabela.length); i++) {
    const mapa = mapearNomes(p.tabela[i] ?? []);
    const pontos = Object.keys(mapa).length + (mapa.titulo !== undefined ? 3 : 0);
    if (pontos > melhor.pontos) melhor = { cabecalho: i, pontos };
  }
  return { cabecalho: melhor.cabecalho, mapa: mapear(p, melhor.cabecalho) };
}

export type LinhaProduto = { linha: number } & Partial<Record<Campo, string | number>>;

export function montarLinhas(p: Planilha, cabecalho: number, mapa: Mapa): LinhaProduto[] {
  const saida: LinhaProduto[] = [];
  for (let i = cabecalho + 1; i < p.tabela.length; i++) {
    const linha = p.tabela[i];
    if (vazia(linha)) continue;
    const item: LinhaProduto = { linha: i + 1 };
    for (const [campo, col] of Object.entries(mapa) as [Campo, number][]) {
      if (ehCampoLink(campo)) {
        const url = enderecoDe(p, i, col);
        if (url) item[campo] = url;
        continue;
      }
      let v = linha[col];
      if (v === null || v === undefined || v === "") continue;
      // no Excel, "13%" vira 0,13 na célula
      if (campo === "comissao_pct" && typeof v === "number" && v > 0 && v < 1) v = Math.round(v * 10000) / 100;
      item[campo] = v;
    }
    if (Object.keys(item).length > 1) saida.push(item);
  }
  return saida;
}

/** Arquivo modelo para baixar (CSV com ";", que o Excel em português abre direto). */
export function modeloCsv(): string {
  const cabecalho = ["Nome do produto", "Preço", "Comissão (%)", "Comissão (R$)", "Vendidos", "Nota", "Loja", "Nicho", "Link do produto", "Link de afiliado", "Link da foto", "Observação"];
  const exemplo = ["Mini seladora portátil", "19,90", "14", "2,79", "10 mil", "4,8", "Casa Prática", "Cozinha", "https://shopee.com.br/...", "https://s.shopee.com.br/...", "", "achei na mineração de hoje"];
  return "﻿" + [cabecalho, exemplo].map((l) => l.join(";")).join("\r\n");
}
