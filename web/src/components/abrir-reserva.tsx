"use client";

import { useState } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { URL_RESERVA } from "@/lib/reserva";

/** Copia já no toque, antes de a outra aba abrir (depois a página perde o foco e o navegador recusa). */
function copiarJa(texto: string): boolean {
  const campo = document.createElement("textarea");
  campo.value = texto;
  campo.readOnly = true;
  campo.style.cssText = "position:fixed;top:0;opacity:0;font-size:16px";
  document.body.append(campo);
  campo.select();
  campo.setSelectionRange(0, texto.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    /* navegador sem esse comando: tenta o outro jeito */
  }
  campo.remove();
  return ok;
}

/** Plano B do Estúdio: copia os dados do produto e abre o Garimpeiro reserva, que escreve com o Claude. */
export function AbrirReserva({ texto, motivo }: { texto: string; motivo?: string }) {
  // guarda o texto copiado: se ela mudar uma opção depois, o aviso de "Copiado" some
  const [copiado, setCopiado] = useState<string | null>(null);
  const [falhou, setFalhou] = useState(false);

  function copiar() {
    setFalhou(false);
    if (copiarJa(texto)) return setCopiado(texto);
    if (!navigator.clipboard) return setFalhou(true);
    navigator.clipboard.writeText(texto).then(
      () => setCopiado(texto),
      () => setFalhou(true),
    );
  }

  return (
    <div
      className={`flex flex-col gap-2 rounded-2xl px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between ${
        motivo ? "bg-amber-50 text-amber-900 ring-1 ring-amber-200" : "bg-zinc-50 text-zinc-600"
      }`}
    >
      <p aria-live="polite">
        {copiado === texto
          ? "Copiado! No reserva, é só colar."
          : falhou
            ? "Não consegui copiar. Toque de novo ou copie os textos do produto à mão."
            : (motivo ?? "Gemini lotado? O reserva faz o mesmo pacote com o Claude.")}{" "}
        <Link href="/conectar-claude" className="whitespace-nowrap underline hover:text-zinc-900">
          Trazer as fotos sozinho
        </Link>
      </p>
      <a
        href={URL_RESERVA}
        target="_blank"
        rel="noopener noreferrer"
        onClick={copiar}
        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-white px-3.5 py-2 font-medium text-zinc-800 ring-1 ring-zinc-300 hover:ring-emerald-600"
      >
        Copiar e abrir no Claude <ExternalLink className="size-4" />
      </a>
    </div>
  );
}
