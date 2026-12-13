"use client";

import { useState, useTransition } from "react";
import { Heart } from "lucide-react";
import { favoritar } from "@/app/(app)/produtos/acoes";

export function Favorito({ id, inicial, className = "" }: { id: string; inicial: boolean; className?: string }) {
  const [marcado, setMarcado] = useState(inicial);
  const [, iniciar] = useTransition();
  function alternar() {
    const novo = !marcado;
    setMarcado(novo);
    iniciar(async () => {
      const r = await favoritar(id, novo);
      if (!r.ok) setMarcado(!novo);
    });
  }
  return (
    <button
      type="button"
      onClick={alternar}
      aria-pressed={marcado}
      aria-label={marcado ? "Tirar dos favoritos" : "Favoritar"}
      className={`grid size-9 place-items-center rounded-full bg-white/90 shadow-sm ring-1 ring-zinc-200 backdrop-blur transition hover:scale-105 ${className}`}
    >
      <Heart className={`size-[18px] ${marcado ? "fill-rose-500 text-rose-500" : "text-zinc-500"}`} />
    </button>
  );
}
