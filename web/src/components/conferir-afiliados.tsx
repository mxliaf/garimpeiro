"use client";

import { useRef, useState, useTransition } from "react";
import { Check, ImagePlus, LoaderCircle, Pencil, Users } from "lucide-react";
import { salvarAfiliados } from "@/app/(app)/produtos/afiliados-acoes";
import { CORES_CONCORRENCIA, LIMITE_AFILIADOS, concorrencia, textoPorAfiliado } from "@/lib/concorrencia";

/** Prints de celular são enormes: reduz e manda em JPEG. */
async function reduzir(arquivo: Blob): Promise<File> {
  const bitmap = await createImageBitmap(arquivo);
  const escala = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * escala);
  canvas.height = Math.round(bitmap.height * escala);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob>((ok, erro) => canvas.toBlob((b) => (b ? ok(b) : erro(new Error("sem imagem"))), "image/jpeg", 0.85));
  return new File([blob], "print.jpg", { type: "image/jpeg" });
}

/** Selo de concorrência (afiliados × vendas). */
export function SeloConcorrencia({ afiliados, vendas, detalhe = true }: { afiliados: number | null; vendas: number | null; detalhe?: boolean }) {
  const c = concorrencia(afiliados, vendas);
  const proporcao = textoPorAfiliado(c.porAfiliado);
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${CORES_CONCORRENCIA[c.nivel]}`}>{c.texto}</span>
      {detalhe && afiliados != null && (
        <span className="text-[11px] text-zinc-500">
          {afiliados.toLocaleString("pt-BR")} afiliados{proporcao ? ` · ${proporcao}` : ""}
        </span>
      )}
    </span>
  );
}

/**
 * Quantos afiliados promoveram o produto. O número só aparece no app da Shopee:
 * entra pelo print (a IA lê) ou digitado.
 */
export function ConferirAfiliados({
  id,
  afiliados: inicialAfiliados,
  vendas: inicialVendas,
  compacto = false,
}: {
  id: string;
  afiliados: number | null;
  vendas: number | null;
  compacto?: boolean;
}) {
  const [afiliados, setAfiliados] = useState(inicialAfiliados);
  const [vendas, setVendas] = useState(inicialVendas);
  const [editando, setEditando] = useState(false);
  const [aviso, setAviso] = useState("");
  const [salvando, iniciar] = useTransition();
  const arquivo = useRef<HTMLInputElement>(null);

  function enviar(dados: FormData) {
    dados.set("id", id);
    setAviso("");
    iniciar(async () => {
      const r = await salvarAfiliados(dados);
      if (!r.ok) return setAviso(r.erro);
      setAfiliados(r.afiliados);
      setVendas(r.vendas);
      setEditando(false);
      const c = concorrencia(r.afiliados, r.vendas);
      setAviso(
        r.doPrint
          ? `Li no print: ${r.afiliados.toLocaleString("pt-BR")} afiliados${r.vendas != null ? ` e ${r.vendas.toLocaleString("pt-BR")} vendidos` : ""}.${c.nivel === "descartar" ? " Mais afiliados que vendas: fica fora da lista." : ""}`
          : "Salvo.",
      );
    });
  }

  async function usarPrint(f: Blob | null | undefined) {
    if (!f) return;
    try {
      const fd = new FormData();
      fd.set("print", await reduzir(f));
      enviar(fd);
    } catch {
      setAviso("Não consegui abrir essa imagem.");
    }
  }

  const botaoPrint = (
    <button
      type="button"
      disabled={salvando}
      onClick={() => arquivo.current?.click()}
      className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-600 disabled:opacity-60"
    >
      {salvando ? <LoaderCircle className="size-3.5 animate-spin" /> : <ImagePlus className="size-3.5" />}
      {salvando ? "Lendo…" : "Mandar print do app"}
    </button>
  );

  return (
    <div
      className={compacto ? "space-y-1.5" : "space-y-2 rounded-2xl bg-zinc-50 p-3"}
      onPaste={(e) => {
        const img = [...e.clipboardData.files].find((f) => f.type.startsWith("image/"));
        if (img) {
          e.preventDefault();
          void usarPrint(img);
        }
      }}
    >
      <input
        ref={arquivo}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        onChange={(e) => {
          void usarPrint(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {!compacto && (
        <p className="flex items-center gap-1.5 text-xs font-medium text-zinc-500">
          <Users className="size-3.5" /> Afiliados que promoveram
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <SeloConcorrencia afiliados={afiliados} vendas={vendas} />
        {afiliados == null || editando ? (
          <>
            {botaoPrint}
            <form
              action={enviar}
              className="inline-flex items-center gap-1"
            >
              <input
                name="afiliados"
                inputMode="numeric"
                placeholder="nº"
                aria-label="Afiliados que promoveram"
                defaultValue={afiliados ?? ""}
                className="w-16 rounded-lg border border-zinc-300 px-2 py-1 text-xs outline-none focus:border-emerald-600"
              />
              <button disabled={salvando} aria-label="Salvar número" className="rounded-lg bg-zinc-200 p-1.5 text-zinc-700 hover:bg-zinc-300 disabled:opacity-60">
                <Check className="size-3.5" />
              </button>
            </form>
          </>
        ) : (
          <button type="button" onClick={() => setEditando(true)} className="inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-zinc-800">
            <Pencil className="size-3" /> mudar
          </button>
        )}
      </div>
      {aviso && <p className="text-xs text-zinc-600">{aviso}</p>}
      {!compacto && afiliados == null && (
        <p className="text-[11px] text-zinc-500">
          No app da Shopee, abra o produto e tire print da parte com &ldquo;Afiliados promoveram&rdquo;. Bom sinal: menos de {LIMITE_AFILIADOS}, e sempre menos afiliados que vendas.
        </p>
      )}
    </div>
  );
}
