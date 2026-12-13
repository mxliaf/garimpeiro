"use client";

import { useActionState } from "react";
import { Pickaxe, LoaderCircle } from "lucide-react";
import { entrar, type EstadoLogin } from "./actions";

export default function PaginaLogin() {
  const [estado, acao, enviando] = useActionState<EstadoLogin, FormData>(entrar, {});

  return (
    <main className="flex min-h-dvh items-center justify-center bg-zinc-50 px-5">
      <form action={acao} className="w-full max-w-sm space-y-5 rounded-3xl bg-white p-7 shadow-sm ring-1 ring-zinc-200">
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-2xl bg-emerald-600 text-white">
            <Pickaxe className="size-6" />
          </span>
          <div>
            <h1 className="text-xl font-semibold text-zinc-900">Garimpeiro</h1>
            <p className="text-sm text-zinc-500">Acesso privado</p>
          </div>
        </div>

        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-zinc-700">E-mail</span>
          <input
            name="email" type="email" autoComplete="email" required
            className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-zinc-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-zinc-700">Senha</span>
          <input
            name="senha" type="password" autoComplete="current-password" required
            className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-zinc-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
          />
        </label>

        {estado.erro && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{estado.erro}</p>}

        <button
          disabled={enviando}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 font-medium text-white transition hover:bg-emerald-700 disabled:opacity-60"
        >
          {enviando && <LoaderCircle className="size-4 animate-spin" />}
          Entrar
        </button>
      </form>
    </main>
  );
}
