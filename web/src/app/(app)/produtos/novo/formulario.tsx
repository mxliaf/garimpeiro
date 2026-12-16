"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { ClipboardPaste, ImagePlus, LoaderCircle, ScanText, Trash2 } from "lucide-react";
import { LISTA_NICHOS } from "@/lib/nichos";
import { lerPrint, salvarProduto, type EstadoSalvar } from "./acoes";

type Campos = Record<
  | "fonte" | "titulo" | "preco" | "preco_original" | "comissao_pct" | "comissao_valor" | "vendas" | "afiliados"
  | "avaliacao" | "loja" | "nicho" | "imagem_url" | "link_produto" | "link_afiliado" | "descricao",
  string
>;

const VAZIO: Campos = {
  fonte: "manual", titulo: "", preco: "", preco_original: "", comissao_pct: "", comissao_valor: "", vendas: "", afiliados: "",
  avaliacao: "", loja: "", nicho: "", imagem_url: "", link_produto: "", link_afiliado: "", descricao: "",
};

/** Lê a imagem e devolve um canvas já reduzido (prints de celular são enormes). */
async function carregarImagem(arquivo: Blob, maximo: number) {
  const bitmap = await createImageBitmap(arquivo);
  const escala = Math.min(1, maximo / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * escala);
  canvas.height = Math.round(bitmap.height * escala);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas;
}

const paraJpeg = (canvas: HTMLCanvasElement, qualidade = 0.85) =>
  new Promise<Blob>((ok, erro) => canvas.toBlob((b) => (b ? ok(b) : erro(new Error("sem imagem"))), "image/jpeg", qualidade));

/** Recorta a caixa [y0, x0, y1, x1] (0–1000) que o Gemini marcou como foto do produto. */
async function recortar(canvas: HTMLCanvasElement, caixa: number[]) {
  const [y0, x0, y1, x1] = caixa.map((v) => Math.min(1000, Math.max(0, v)) / 1000);
  const w = Math.round((x1 - x0) * canvas.width);
  const h = Math.round((y1 - y0) * canvas.height);
  if (w < 40 || h < 40) return null;
  const lado = Math.min(900, Math.max(w, h));
  const escala = lado / Math.max(w, h);
  const saida = document.createElement("canvas");
  saida.width = Math.round(w * escala);
  saida.height = Math.round(h * escala);
  saida.getContext("2d")!.drawImage(canvas, x0 * canvas.width, y0 * canvas.height, w, h, 0, 0, saida.width, saida.height);
  return paraJpeg(saida, 0.88);
}

export function FormularioNovo() {
  const [campos, setCampos] = useState<Campos>(VAZIO);
  const [print, setPrint] = useState<string | null>(null);
  const [foto, setFoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [aviso, setAviso] = useState("");
  const [lendo, iniciarLeitura] = useTransition();
  const [estado, salvar, salvando] = useActionState<EstadoSalvar, FormData>(salvarProduto, {});
  const entradaArquivo = useRef<HTMLInputElement>(null);

  const mudar = (k: keyof Campos) => (e: { target: { value: string } }) => setCampos((c) => ({ ...c, [k]: e.target.value }));

  function usarPrint(arquivo: Blob) {
    setAviso("");
    iniciarLeitura(async () => {
      try {
        const canvas = await carregarImagem(arquivo, 1600);
        const jpeg = await paraJpeg(canvas);
        setPrint((antigo) => {
          if (antigo) URL.revokeObjectURL(antigo);
          return URL.createObjectURL(jpeg);
        });
        const fd = new FormData();
        fd.set("print", new File([jpeg], "print.jpg", { type: "image/jpeg" }));
        const r = await lerPrint(fd);
        if (!r.ok) return setAviso(r.erro);
        const d = r.dados;
        const n = (v: number | undefined) => (v == null ? "" : String(v).replace(".", ","));
        const r$ = (v: number | undefined) => (v == null ? "" : v.toFixed(2).replace(".", ","));
        setCampos((c) => ({
          ...c,
          fonte: d.fonte ?? c.fonte,
          titulo: d.titulo ?? c.titulo,
          preco: r$(d.preco) || c.preco,
          preco_original: r$(d.preco_original) || c.preco_original,
          comissao_pct: n(d.comissao_pct) || c.comissao_pct,
          comissao_valor: r$(d.comissao_valor) || c.comissao_valor,
          vendas: d.vendas == null ? c.vendas : String(Math.round(d.vendas)),
          afiliados: d.afiliados == null ? c.afiliados : String(Math.round(d.afiliados)),
          avaliacao: n(d.avaliacao) || c.avaliacao,
          loja: d.loja ?? c.loja,
          nicho: d.nicho && LISTA_NICHOS.includes(d.nicho) ? d.nicho : c.nicho,
          descricao: d.descricao ?? c.descricao,
        }));
        const recorte = d.foto?.length === 4 ? await recortar(canvas, d.foto) : null;
        if (recorte) {
          setFoto((antiga) => {
            if (antiga) URL.revokeObjectURL(antiga.url);
            return { blob: recorte, url: URL.createObjectURL(recorte) };
          });
        }
        setAviso(recorte ? "Pronto! Confira os dados e a foto antes de salvar." : "Pronto! Confira os dados. Não achei a foto do produto no print.");
      } catch {
        setAviso("Não consegui abrir essa imagem.");
      }
    });
  }

  // Ctrl+V / colar no celular em qualquer lugar da página
  useEffect(() => {
    function aoColar(e: ClipboardEvent) {
      const item = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith("image/"));
      const arquivo = item?.getAsFile();
      if (arquivo) {
        e.preventDefault();
        usarPrint(arquivo);
      }
    }
    window.addEventListener("paste", aoColar);
    return () => window.removeEventListener("paste", aoColar);
  });

  async function colarDoBotao() {
    try {
      const itens = await navigator.clipboard.read();
      for (const item of itens) {
        const tipo = item.types.find((t) => t.startsWith("image/"));
        if (tipo) return usarPrint(await item.getType(tipo));
      }
      setAviso("Não tem imagem copiada. Copie o print e tente de novo, ou escolha o arquivo.");
    } catch {
      setAviso("O navegador não deixou colar por aqui. Use Ctrl+V ou escolha o arquivo.");
    }
  }

  const erroDe = (k: string) => estado.campos?.[k]?.[0];

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,380px)_1fr]">
      <section
        className="space-y-3 rounded-3xl bg-white p-4 ring-1 ring-zinc-200 sm:p-5"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const arquivo = [...e.dataTransfer.files].find((f) => f.type.startsWith("image/"));
          if (arquivo) usarPrint(arquivo);
        }}
      >
        <h2 className="flex items-center gap-2 font-semibold">
          <ScanText className="size-5 text-emerald-600" /> Preencher com um print
        </h2>
        <p className="text-sm text-zinc-500">
          Tire um print do produto na Shopee, no TikTok Shop ou no painel de afiliados. A IA lê os dados e recorta a foto.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={colarDoBotao}
            disabled={lendo}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            <ClipboardPaste className="size-4" /> Colar print
          </button>
          <button
            type="button"
            onClick={() => entradaArquivo.current?.click()}
            disabled={lendo}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-zinc-100 py-2.5 text-sm font-semibold hover:bg-zinc-200 disabled:opacity-60"
          >
            <ImagePlus className="size-4" /> Escolher imagem
          </button>
          <input
            ref={entradaArquivo}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const arquivo = e.target.files?.[0];
              if (arquivo) usarPrint(arquivo);
              e.target.value = "";
            }}
          />
        </div>
        <p className="text-center text-xs text-zinc-400">ou arraste a imagem para cá · no computador, Ctrl+V também funciona</p>

        {lendo && (
          <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            <LoaderCircle className="size-4 animate-spin" /> Lendo o print…
          </p>
        )}
        {aviso && !lendo && <p className="rounded-xl bg-zinc-100 px-3 py-2 text-sm text-zinc-700">{aviso}</p>}

        <div className="grid grid-cols-2 gap-3">
          {print && (
            <figure className="space-y-1">
              {/* eslint-disable-next-line @next/next/no-img-element -- prévia local */}
              <img src={print} alt="Print enviado" className="max-h-64 w-full rounded-xl object-contain ring-1 ring-zinc-200" />
              <figcaption className="text-center text-xs text-zinc-500">Print</figcaption>
            </figure>
          )}
          {foto && (
            <figure className="space-y-1">
              {/* eslint-disable-next-line @next/next/no-img-element -- prévia local */}
              <img src={foto.url} alt="Foto do produto recortada" className="aspect-square w-full rounded-xl bg-white object-contain ring-1 ring-zinc-200" />
              <figcaption className="flex items-center justify-center gap-2 text-xs text-zinc-500">
                Foto do produto
                <button type="button" onClick={() => setFoto(null)} aria-label="Tirar a foto" className="text-zinc-400 hover:text-red-600">
                  <Trash2 className="size-3.5" />
                </button>
              </figcaption>
            </figure>
          )}
        </div>
      </section>

      <form
        action={(fd) => {
          if (foto) fd.set("foto", new File([foto.blob], "foto.jpg", { type: "image/jpeg" }));
          salvar(fd);
        }}
        className="space-y-4 rounded-3xl bg-white p-4 ring-1 ring-zinc-200 sm:p-5"
      >
        <h2 className="font-semibold">Dados do produto</h2>

        <Campo rotulo="Nome do produto *" erro={erroDe("titulo")}>
          <input name="titulo" value={campos.titulo} onChange={mudar("titulo")} required maxLength={500} className={estiloCampo} />
        </Campo>

        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Loja de origem">
            <select name="fonte" value={campos.fonte} onChange={mudar("fonte")} className={estiloCampo}>
              <option value="shopee">Shopee</option>
              <option value="tiktok">TikTok Shop</option>
              <option value="manual">Outra</option>
            </select>
          </Campo>
          <Campo rotulo="Nicho">
            <select name="nicho" value={campos.nicho} onChange={mudar("nicho")} className={estiloCampo}>
              <option value="">Descobrir pelo nome</option>
              {LISTA_NICHOS.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </Campo>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Campo rotulo="Preço (R$)" erro={erroDe("preco")}>
            <input name="preco" inputMode="decimal" value={campos.preco} onChange={mudar("preco")} placeholder="29,90" className={estiloCampo} />
          </Campo>
          <Campo rotulo="Preço sem desconto">
            <input name="preco_original" inputMode="decimal" value={campos.preco_original} onChange={mudar("preco_original")} className={estiloCampo} />
          </Campo>
          <Campo rotulo="Comissão (%)" erro={erroDe("comissao_pct")}>
            <input name="comissao_pct" inputMode="decimal" value={campos.comissao_pct} onChange={mudar("comissao_pct")} placeholder="12" className={estiloCampo} />
          </Campo>
          <Campo rotulo="Comissão (R$)">
            <input name="comissao_valor" inputMode="decimal" value={campos.comissao_valor} onChange={mudar("comissao_valor")} className={estiloCampo} />
          </Campo>
          <Campo rotulo="Vendidos">
            <input name="vendas" inputMode="numeric" value={campos.vendas} onChange={mudar("vendas")} placeholder="3,3 mil" className={estiloCampo} />
          </Campo>
          <Campo rotulo="Nota">
            <input name="avaliacao" inputMode="decimal" value={campos.avaliacao} onChange={mudar("avaliacao")} placeholder="4,8" className={estiloCampo} />
          </Campo>
          <Campo rotulo="Afiliados promoveram">
            <input name="afiliados" inputMode="numeric" value={campos.afiliados} onChange={mudar("afiliados")} placeholder="74" className={estiloCampo} />
          </Campo>
          <Campo rotulo="Loja / vendedor">
            <input name="loja" value={campos.loja} onChange={mudar("loja")} className={estiloCampo} />
          </Campo>
        </div>

        <Campo rotulo="Link do produto" erro={erroDe("link_produto")}>
          <input name="link_produto" type="url" value={campos.link_produto} onChange={mudar("link_produto")} placeholder="https://shopee.com.br/…" className={estiloCampo} />
        </Campo>
        <Campo rotulo="Seu link de afiliado" erro={erroDe("link_afiliado")}>
          <input name="link_afiliado" type="url" value={campos.link_afiliado} onChange={mudar("link_afiliado")} placeholder="https://s.shopee.com.br/…" className={estiloCampo} />
        </Campo>
        {!foto && (
          <Campo rotulo="Link da foto (opcional)" erro={erroDe("imagem_url")}>
            <input name="imagem_url" type="url" value={campos.imagem_url} onChange={mudar("imagem_url")} placeholder="https://…" className={estiloCampo} />
          </Campo>
        )}
        <Campo rotulo="Descrição">
          <textarea name="descricao" rows={3} value={campos.descricao} onChange={mudar("descricao")} className={estiloCampo} />
        </Campo>

        {estado.erro && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{estado.erro}</p>}
        <button
          disabled={salvando || lendo}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
        >
          {salvando && <LoaderCircle className="size-4 animate-spin" />}
          {salvando ? "Salvando…" : "Salvar produto"}
        </button>
      </form>
    </div>
  );
}

const estiloCampo =
  "w-full rounded-xl border border-zinc-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20";

function Campo({ rotulo, erro, children }: { rotulo: string; erro?: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-zinc-600">{rotulo}</span>
      {children}
      {erro && <span className="block text-xs text-red-600">{erro}</span>}
    </label>
  );
}
