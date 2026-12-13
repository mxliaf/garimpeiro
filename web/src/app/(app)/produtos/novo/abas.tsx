"use client";

import { useState } from "react";
import { FileSpreadsheet, ScanText } from "lucide-react";

/** Troca entre "print ou à mão" e "planilha" sem sair da página. */
export function Abas({ umPorUm, planilha }: { umPorUm: React.ReactNode; planilha: React.ReactNode }) {
  const [aba, setAba] = useState<"um" | "planilha">("um");
  const botao = (valor: typeof aba, rotulo: string, Icone: typeof ScanText) => (
    <button
      type="button"
      role="tab"
      aria-selected={aba === valor}
      onClick={() => setAba(valor)}
      className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
        aba === valor ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-600 hover:text-zinc-900"
      }`}
    >
      <Icone className="size-4" /> {rotulo}
    </button>
  );
  return (
    <div className="space-y-5">
      <div role="tablist" className="inline-flex gap-1 rounded-xl bg-zinc-100 p-1">
        {botao("um", "Print ou à mão", ScanText)}
        {botao("planilha", "Planilha", FileSpreadsheet)}
      </div>
      <div hidden={aba !== "um"}>{umPorUm}</div>
      <div hidden={aba !== "planilha"}>{planilha}</div>
    </div>
  );
}
