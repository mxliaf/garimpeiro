/**
 * Leitura de planilhas no navegador (tela Adicionar → Planilha).
 * CSV/TSV com papaparse; Excel (.xlsx) abrindo o arquivo (é um zip de XMLs) com fflate.
 */
import { unzipSync, strFromU8 } from "fflate";
import Papa from "papaparse";

export type Celula = string | number | null;
export type Tabela = Celula[][];

export const CAMPOS = {
  titulo: "Nome do produto",
  preco: "Preço",
  preco_original: "Preço sem desconto",
  comissao_pct: "Comissão (%)",
  comissao_valor: "Comissão (R$)",
  vendas: "Vendidos",
  avaliacao: "Nota",
  loja: "Loja",
  nicho: "Nicho",
  link_produto: "Link do produto",
  link_afiliado: "Link de afiliado",
  imagem_url: "Link da foto",
  fonte: "Plataforma",
  descricao: "Descrição / observação",
} as const;
export type Campo = keyof typeof CAMPOS;
export type Mapa = Partial<Record<Campo, number>>;

// ---------- leitura ----------

export async function lerPlanilha(arquivo: File): Promise<Tabela> {
  const nome = arquivo.name.toLowerCase();
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  if (nome.endsWith(".xlsx") || nome.endsWith(".xlsm")) return lerXlsx(bytes);
  if (nome.endsWith(".xls") || nome.endsWith(".ods") || nome.endsWith(".numbers")) {
    throw new Error("Esse formato não dá para ler. No Excel ou no Google Planilhas, salve como .xlsx ou .csv.");
  }
  return lerCsv(decodificar(bytes));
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

function lerXlsx(bytes: Uint8Array): Tabela {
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
      const link = links.get(ref);
      if (link && (typeof valor !== "string" || !/^https?:\/\//i.test(valor))) valor = link;
      celulas[colunaDe(ref)] = typeof valor === "string" ? valor.trim() || null : valor;
    }
    tabela[n] = Array.from(celulas, (x) => x ?? null);
  }
  return aparar(Array.from(tabela, (l) => l ?? []));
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

// ordem importa: as regras mais específicas vêm antes
const REGRAS: [Campo, RegExp][] = [
  ["link_afiliado", /afiliad|affiliate/],
  ["imagem_url", /imagem|foto|image|img|thumb/],
  ["link_produto", /link|url|endereco/],
  ["comissao_valor", /(comissao|commission).*(r\$|valor|reais)|(r\$|valor).*(comissao|commission)|ganh|lucro/],
  ["comissao_pct", /comissao|commission|taxa/],
  ["comissao_valor", /comissao|commission/],
  ["preco_original", /preco.*(original|antigo|cheio|sem desconto)|^de$|original/],
  ["preco", /preco|valor|price/],
  ["vendas", /vend|sold|sales|pedidos/],
  ["avaliacao", /avalia|^nota$|rating|estrela/],
  ["loja", /loja|vendedor|shop|seller|store/],
  ["nicho", /nicho|categoria|category/],
  ["fonte", /plataforma|origem|fonte|marketplace|^site$/],
  ["titulo", /nome|produto|titulo|title|name|product|^item$/],
  ["descricao", /descri|observ|^obs|anota/],
];

/** Quais colunas são quais, olhando os nomes de uma linha de cabeçalho. */
export function mapear(cabecalho: Celula[]): Mapa {
  const mapa: Mapa = {};
  cabecalho.forEach((celula, col) => {
    const nome = normalizar(celula);
    if (!nome || typeof celula === "number") return;
    const regra = REGRAS.find(([campo, re]) => mapa[campo] === undefined && re.test(nome));
    if (regra) mapa[regra[0]] = col;
  });
  return mapa;
}

/** Acha a linha de cabeçalho (entre as 10 primeiras) e quais colunas são quais. */
export function reconhecer(tabela: Tabela): { cabecalho: number; mapa: Mapa } {
  let melhor = { cabecalho: 0, mapa: {} as Mapa, pontos: -1 };
  for (let i = 0; i < Math.min(10, tabela.length); i++) {
    const mapa = mapear(tabela[i] ?? []);
    const pontos = Object.keys(mapa).length + (mapa.titulo !== undefined ? 3 : 0);
    if (pontos > melhor.pontos) melhor = { cabecalho: i, mapa, pontos };
  }
  return { cabecalho: melhor.cabecalho, mapa: melhor.mapa };
}

export type LinhaProduto = { linha: number } & Partial<Record<Campo, string | number>>;

export function montarLinhas(tabela: Tabela, cabecalho: number, mapa: Mapa): LinhaProduto[] {
  const saida: LinhaProduto[] = [];
  for (let i = cabecalho + 1; i < tabela.length; i++) {
    const linha = tabela[i];
    if (vazia(linha)) continue;
    const item: LinhaProduto = { linha: i + 1 };
    for (const [campo, col] of Object.entries(mapa) as [Campo, number][]) {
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
