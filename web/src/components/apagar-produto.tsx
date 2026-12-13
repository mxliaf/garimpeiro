"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { apagarProduto } from "@/app/(app)/produtos/acoes";

export function ApagarProduto({ id }: { id: string }) {
  const [confirmando, setConfirmando] = useState(false);
  const [erro, setErro] = useState("");
  const [apagando, iniciar] = useTransition();
  if (!confirmando) {
    return (
      <button
        type="button"
        onClick={() => setConfirmando(true)}
        className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm text-zinc-500 hover:bg-red-50 hover:text-red-700"
      >
        <Trash2 className="size-4" /> Apagar
      </button>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">
      Apagar este produto e os conteúdos gerados para ele?
      <button
        type="button"
        disabled={apagando}
        onClick={() =>
          iniciar(async () => {
            const r = await apagarProduto(id);
            if (r && !r.ok) setErro(r.erro);
          })
        }
        className="rounded-lg bg-red-600 px-3 py-1 font-semibold text-white hover:bg-red-700 disabled:opacity-60"
      >
        {apagando ? "Apagando…" : "Apagar"}
      </button>
      <button type="button" onClick={() => setConfirmando(false)} className="rounded-lg px-2 py-1 hover:bg-red-100">
        Cancelar
      </button>
      {erro && <span className="w-full">{erro}</span>}
    </div>
  );
}
