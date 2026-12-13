"use client";

import { useRef, useState, type ClipboardEvent } from "react";
import Link from "next/link";
import { CircleCheck, ClipboardPaste, Download, FileSpreadsheet, LoaderCircle, TriangleAlert, Upload } from "lucide-react";
import {
  CAMPOS,
  CAMPOS_LINK,
  lerColado,
  lerPlanilha,
  mapear,
  modeloCsv,
  montarLinhas,
  reconhecer,
  type Campo,
  type Mapa,
  type Planilha,
} from "@/lib/planilha";
import { importarProdutos, type ResultadoImportar } from "./acoes";

const TAMANHO_LOTE = 50;
const MAX_LINHAS = 5000;

type Lida = { nome: string; planilha: Planilha; cabecalho: number; mapa: Mapa };

const letra = (i: number) => {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};

export function ImportarPlanilha() {
  const entrada = useRef<HTMLInputElement>(null);
  const [lida, setLida] = useState<Lida | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [lendo, setLendo] = useState(false);
  const [progresso, setProgresso] = useState<{ feitos: number; total: number } | null>(null);
  const [resultado, setResultado] = useState<ResultadoImportar | null>(null);

  function usar(nome: string, planilha: Planilha) {
    if (planilha.tabela.length < 2) throw new Error("Não achei linhas de produto nessa planilha.");
    const { cabecalho, mapa } = reconhecer(planilha);
    setLida({ nome, planilha, cabecalho, mapa });
  }

  async function abrir(arquivo: File) {
    setErro(null);
    setResultado(null);
    if (arquivo.size > 15_000_000) return setErro("Planilha grande demais (máximo 15 MB).");
    setLendo(true);
    try {
      usar(arquivo.name, await lerPlanilha(arquivo));
    } catch (e) {
      setLida(null);
      setErro(e instanceof Error ? e.message : "Não consegui ler esse arquivo.");
    } finally {
      setLendo(false);
    }
  }

  function colar(e: ClipboardEvent) {
    e.preventDefault();
    if (importando) return;
    setErro(null);
    setResultado(null);
    const html = e.clipboardData.getData("text/html");
    const texto = e.clipboardData.getData("text/plain");
    if (html.length + texto.length > 15_000_000) return setErro("Coisa demais de uma vez (máximo 15 MB).");
    try {
      usar("células coladas", lerColado(html, texto));
    } catch (err) {
      setLida(null);
      setErro(err instanceof Error ? err.message : "Não consegui ler o que foi colado.");
    }
  }

  function baixarModelo() {
    const url = URL.createObjectURL(new Blob([modeloCsv()], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "modelo-garimpeiro.csv" });
    a.click();
    URL.revokeObjectURL(url);
  }

  const linhas = lida ? montarLinhas(lida.planilha, lida.cabecalho, lida.mapa) : [];
  const usados = (Object.keys(CAMPOS) as Campo[]).filter((c) => lida?.mapa[c] !== undefined);
  const temNome = lida && (lida.mapa.titulo !== undefined || lida.mapa.link_produto !== undefined);
  const semLinks = lida && !CAMPOS_LINK.some((c) => c !== "imagem_url" && lida.mapa[c] !== undefined);
  const comFoto = linhas.filter((l) => l.imagem_url).length;
  const colunas = lida ? Math.max(...lida.planilha.tabela.map((l) => l.length)) : 0;
  const nomeColuna = (i: number) => {
    const c = lida?.planilha.tabela[lida.cabecalho]?.[i];
    return `${letra(i)}${c !== null && c !== undefined && c !== "" ? ` · ${String(c).slice(0, 30)}` : ""}`;
  };

  async function importar() {
    if (!lida || !linhas.length) return;
    const lista = linhas.slice(0, MAX_LINHAS);
    const total: ResultadoImportar = { criados: 0, atualizados: 0, erros: [] };
    setResultado(null);
    setProgresso({ feitos: 0, total: lista.length });
    for (let i = 0; i < lista.length; i += TAMANHO_LOTE) {
      const lote = lista.slice(i, i + TAMANHO_LOTE);
      try {
        const r = await importarProdutos(lote, lida.nome);
        total.criados += r.criados;
        total.atualizados += r.atualizados;
        total.erros.push(...r.erros);
      } catch {
        total.erros.push(...lote.map((l) => ({ linha: l.linha, motivo: "falhou a conexão, importe de novo" })));
      }
      setProgresso({ feitos: Math.min(i + TAMANHO_LOTE, lista.length), total: lista.length });
    }
    setProgresso(null);
    setResultado(total);
  }

  const importando = progresso !== null;

  return (
    <div className="space-y-5">
      <section
        className="space-y-3 rounded-3xl bg-white p-4 ring-1 ring-zinc-200 sm:p-5"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const arquivo = e.dataTransfer.files[0];
          if (arquivo && !importando) abrir(arquivo);
        }}
      >
        <h2 className="flex items-center gap-2 font-semibold">
          <FileSpreadsheet className="size-5 text-emerald-600" /> Importar planilha
        </h2>
        <p className="text-sm text-zinc-500">
          Excel (.xlsx) ou CSV, com uma linha por produto. Eu reconheço as colunas pelo nome (Produto, Preço, Comissão, Vendidos,
          Link…) e você confere antes de importar. Se o produto já estiver aqui, ele é atualizado em vez de duplicar.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => entrada.current?.click()}
            disabled={lendo || importando}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {lendo ? <LoaderCircle className="size-4 animate-spin" /> : <Upload className="size-4" />} Escolher planilha
          </button>
          <button
            type="button"
            onClick={baixarModelo}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-zinc-100 px-4 py-2.5 text-sm font-semibold hover:bg-zinc-200"
          >
            <Download className="size-4" /> Baixar modelo
          </button>
          <input
            ref={entrada}
            type="file"
            accept=".xlsx,.xlsm,.csv,.tsv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            hidden
            onChange={(e) => {
              const arquivo = e.target.files?.[0];
              if (arquivo) abrir(arquivo);
              e.target.value = "";
            }}
          />
        </div>
        <p className="text-xs text-zinc-400">ou arraste o arquivo para cá. No Google Planilhas: Arquivo → Fazer download → .xlsx.</p>
        <div
          tabIndex={0}
          role="textbox"
          aria-label="Colar células da planilha"
          onPaste={colar}
          className="flex cursor-text items-center gap-3 rounded-2xl border-2 border-dashed border-zinc-200 px-4 py-3 text-sm text-zinc-500 outline-none focus:border-emerald-500 focus:bg-emerald-50/40"
        >
          <ClipboardPaste className="size-5 shrink-0 text-emerald-600" />
          <span>
            <b className="font-semibold text-zinc-700">Ou cole as células aqui</b>: na planilha, selecione tudo (com a linha dos nomes
            das colunas), copie com Ctrl+C, clique aqui e cole com Ctrl+V. Colando, os links escondidos atrás dos textos vêm junto.
          </span>
        </div>
        {erro && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}
      </section>

      {lida && (
        <section className="space-y-4 rounded-3xl bg-white p-4 ring-1 ring-zinc-200 sm:p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold">Conferir colunas</h2>
            <p className="text-sm text-zinc-500">
              {lida.nome} · {linhas.length} {linhas.length === 1 ? "produto" : "produtos"}
              {linhas.length > MAX_LINHAS && ` (importo os ${MAX_LINHAS} primeiros)`}
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(Object.keys(CAMPOS) as Campo[]).map((campo) => (
              <label key={campo} className="block space-y-1">
                <span className="text-xs font-medium text-zinc-600">
                  {CAMPOS[campo]}
                  {campo === "titulo" && <span className="text-zinc-400"> *</span>}
                </span>
                <select
                  value={lida.mapa[campo] ?? ""}
                  disabled={importando}
                  onChange={(e) => {
                    const mapa = { ...lida.mapa };
                    if (e.target.value === "") delete mapa[campo];
                    else mapa[campo] = Number(e.target.value);
                    setLida({ ...lida, mapa });
                    setResultado(null);
                  }}
                  className={`w-full rounded-xl border px-3 py-2 text-sm outline-none focus:border-emerald-600 ${
                    lida.mapa[campo] !== undefined ? "border-emerald-600/40 bg-emerald-50/50" : "border-zinc-300 bg-white text-zinc-400"
                  }`}
                >
                  <option value="">— não usar —</option>
                  {Array.from({ length: colunas }, (_, i) => (
                    <option key={i} value={i}>
                      {nomeColuna(i)}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>

          <label className="flex items-center gap-2 text-sm text-zinc-600">
            Os nomes das colunas estão na linha
            <select
              value={lida.cabecalho}
              disabled={importando}
              onChange={(e) => {
                const cabecalho = Number(e.target.value);
                setLida({ ...lida, cabecalho, mapa: mapear(lida.planilha, cabecalho) });
                setResultado(null);
              }}
              className="rounded-lg border border-zinc-300 px-2 py-1 text-sm"
            >
              {Array.from({ length: Math.min(10, lida.planilha.tabela.length - 1) }, (_, i) => (
                <option key={i} value={i}>
                  {i + 1}
                </option>
              ))}
            </select>
          </label>

          {linhas.length > 0 && (
            <div className="overflow-x-auto rounded-2xl ring-1 ring-zinc-200">
              <table className="w-full min-w-max text-left text-xs">
                <thead className="bg-zinc-50 text-zinc-500">
                  <tr>
                    <th className="px-3 py-2 font-medium">Linha</th>
                    {usados.map((c) => (
                      <th key={c} className="px-3 py-2 font-medium">
                        {CAMPOS[c]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {linhas.slice(0, 5).map((l) => (
                    <tr key={l.linha} className="border-t border-zinc-100">
                      <td className="px-3 py-2 text-zinc-400">{l.linha}</td>
                      {usados.map((c) => (
                        <td key={c} className="max-w-56 truncate px-3 py-2">
                          {l[c] ?? <span className="text-zinc-300">—</span>}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {linhas.length > 5 && <p className="border-t border-zinc-100 px-3 py-2 text-xs text-zinc-400">e mais {linhas.length - 5}…</p>}
            </div>
          )}

          <p className="text-xs text-zinc-400">* Sem nome, uso o nome que vem no link da Shopee.</p>

          {semLinks && (
            <div className="flex gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" />
              <p>
                Não achei os links dos produtos. Se na sua planilha o link fica escondido atrás de um texto (como “Abrir”), o .csv
                perde esse link. Baixe a planilha como <b>.xlsx</b> ou copie as células e cole no quadro acima. Se os produtos
                já estiverem aqui, importar de novo só completa o que faltava.
              </p>
            </div>
          )}
          {!semLinks && linhas.length > 0 && comFoto < linhas.length && (
            <p className="rounded-xl bg-zinc-50 px-3 py-2 text-xs text-zinc-500">
              {comFoto
                ? `${linhas.length - comFoto} ${linhas.length - comFoto === 1 ? "produto está" : "produtos estão"} sem foto na planilha.`
                : "A planilha não tem as fotos."} Depois
              de importar, abra o produto na Shopee e clique em Capturar na extensão: a foto entra no mesmo produto, sem duplicar.
            </p>
          )}

          {!temNome && (
            <p className="flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
              <TriangleAlert className="size-4 shrink-0" /> Escolha qual coluna tem o nome do produto (ou o link da Shopee).
            </p>
          )}

          {progresso && (
            <div className="space-y-1.5">
              <div className="h-2 overflow-hidden rounded-full bg-zinc-100">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all"
                  style={{ width: `${Math.round((progresso.feitos / progresso.total) * 100)}%` }}
                />
              </div>
              <p className="text-xs text-zinc-500">
                Importando {progresso.feitos} de {progresso.total}…
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={importar}
            disabled={!temNome || !linhas.length || importando}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {importando && <LoaderCircle className="size-4 animate-spin" />}
            {importando ? "Importando…" : `Importar ${Math.min(linhas.length, MAX_LINHAS)} ${linhas.length === 1 ? "produto" : "produtos"}`}
          </button>
        </section>
      )}

      {resultado && (
        <section className="space-y-3 rounded-3xl bg-white p-4 ring-1 ring-zinc-200 sm:p-5">
          <p className="flex items-center gap-2 font-semibold text-emerald-700">
            <CircleCheck className="size-5" />
            {resultado.criados} {resultado.criados === 1 ? "produto novo" : "produtos novos"}
            {resultado.atualizados > 0 && ` · ${resultado.atualizados} ${resultado.atualizados === 1 ? "atualizado" : "atualizados"}`}
          </p>
          {resultado.erros.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-sm text-amber-800">
                {resultado.erros.length} {resultado.erros.length === 1 ? "linha ficou de fora" : "linhas ficaram de fora"}:
              </p>
              <ul className="max-h-48 space-y-0.5 overflow-y-auto rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
                {resultado.erros.map((e, i) => (
                  <li key={`${e.linha}-${i}`}>
                    Linha {e.linha}: {e.motivo}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Link href="/" className="inline-flex rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-zinc-700">
            Ver produtos
          </Link>
        </section>
      )}
    </div>
  );
}
