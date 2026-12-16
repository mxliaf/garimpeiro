"use client";

import { useActionState, useRef } from "react";
import { ClipboardPaste, Link2, LoaderCircle } from "lucide-react";
import { adicionarPorLink, type EstadoLink } from "./acoes";

/** Só o link: a API de Afiliados traz nome, foto, preço, comissão, vendas, nota e loja. */
export function LinkShopee() {
  const [estado, enviar, buscando] = useActionState<EstadoLink, FormData>(adicionarPorLink, {});
  const formulario = useRef<HTMLFormElement>(null);
  const campo = useRef<HTMLInputElement>(null);

  // colou o link: já busca, sem precisar apertar o botão
  const buscarLogo = () => setTimeout(() => campo.current?.value.trim() && formulario.current?.requestSubmit(), 0);

  async function colar() {
    try {
      const texto = await navigator.clipboard.readText();
      if (campo.current && texto.trim()) {
        campo.current.value = texto.trim();
        buscarLogo();
        return;
      }
    } catch {
      // o navegador não deixou ler: a pessoa cola no campo
    }
    campo.current?.focus();
  }

  return (
    <section className="max-w-xl space-y-3 rounded-3xl bg-white p-4 ring-1 ring-zinc-200 sm:p-5">
      <h2 className="flex items-center gap-2 font-semibold">
        <Link2 className="size-5 text-emerald-600" /> Adicionar pelo link da Shopee
      </h2>
      <p className="text-sm text-zinc-500">
        No app, abra o produto, toque em <strong>Compartilhar</strong> e copie o link. Cole aqui: nome, foto, preço, comissão,
        vendas, nota e loja vêm sozinhos, e o seu link de afiliada também.
      </p>
      <form ref={formulario} action={enviar} className="space-y-2">
        <input
          ref={campo}
          key={estado.link ?? ""}
          name="link"
          defaultValue={estado.link}
          required
          autoFocus
          disabled={buscando}
          onPaste={buscarLogo}
          placeholder="https://s.shopee.com.br/…"
          aria-label="Link do produto na Shopee"
          className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 disabled:bg-zinc-50"
        />
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={colar}
            disabled={buscando}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-zinc-100 py-2.5 text-sm font-semibold hover:bg-zinc-200 disabled:opacity-60"
          >
            <ClipboardPaste className="size-4" /> Colar link
          </button>
          <button
            type="submit"
            disabled={buscando}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {buscando ? <LoaderCircle className="size-4 animate-spin" /> : <Link2 className="size-4" />}
            {buscando ? "Buscando…" : "Puxar produto"}
          </button>
        </div>
      </form>
      {buscando && (
        <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          <LoaderCircle className="size-4 animate-spin" /> Buscando o produto na Shopee…
        </p>
      )}
      {estado.erro && !buscando && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{estado.erro}</p>}
      <p className="text-xs text-zinc-400">
        Se o produto já estiver na lista, ele é atualizado (não duplica). Depois, na página dele, mande o print do app para
        conferir quantos afiliados promoveram.
      </p>
    </section>
  );
}
