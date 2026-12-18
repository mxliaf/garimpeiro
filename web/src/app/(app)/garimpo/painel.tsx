"use client";

import { useActionState } from "react";
import { LoaderCircle, Pickaxe, Save } from "lucide-react";
import type { ConfigGarimpo } from "@/lib/shopee/garimpo";
import { garimpar, type EstadoGarimpo } from "./acoes";

const estiloCampo =
  "w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20";

const numero = (v: number | undefined) => (v == null ? "" : String(v).replace(".", ","));

/** Escolhas do garimpo e o botão "Garimpar agora". */
export function PainelGarimpo({ config, temApi }: { config: ConfigGarimpo; temApi: boolean }) {
  const [estado, enviar, rodando] = useActionState<EstadoGarimpo, FormData>(garimpar, {});
  const r = estado.resumo;

  return (
    <form action={enviar} className="space-y-4 rounded-3xl bg-white p-4 ring-1 ring-zinc-200 sm:p-5">
      <div className="grid gap-4 lg:grid-cols-2">
        <label className="block space-y-1">
          <span className="text-sm font-medium">O que buscar (uma por linha)</span>
          <textarea name="palavras" rows={6} defaultValue={config.palavras.join("\n")} className={estiloCampo} />
          <span className="text-xs text-zinc-500">Para cada uma, o app olha 300 produtos da Shopee e pula os campeões de venda, que já têm afiliados demais.</span>
        </label>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Campo rotulo="Comissão mínima (%)">
              <input name="comissaoMin" inputMode="decimal" defaultValue={numero(config.comissaoMin)} className={estiloCampo} />
            </Campo>
            <Campo rotulo="Vendas mínimas">
              <input name="vendasMin" inputMode="numeric" defaultValue={numero(config.vendasMin)} className={estiloCampo} />
            </Campo>
            <Campo rotulo="Vendas máximas">
              <input name="vendasMax" inputMode="numeric" defaultValue={numero(config.vendasMax)} placeholder="sem teto" className={estiloCampo} />
            </Campo>
            <Campo rotulo="Nota mínima">
              <input name="notaMin" inputMode="decimal" defaultValue={numero(config.notaMin)} className={estiloCampo} />
            </Campo>
            <Campo rotulo="Preço mínimo (R$)">
              <input name="precoMin" inputMode="decimal" defaultValue={numero(config.precoMin)} placeholder="—" className={estiloCampo} />
            </Campo>
            <Campo rotulo="Preço máximo (R$)">
              <input name="precoMax" inputMode="decimal" defaultValue={numero(config.precoMax)} placeholder="—" className={estiloCampo} />
            </Campo>
            <Campo rotulo="Quantos por busca">
              <input name="porPalavra" inputMode="numeric" defaultValue={numero(config.porPalavra)} className={estiloCampo} />
            </Campo>
          </div>
          <Campo rotulo="Ignorar produtos com estas palavras no nome">
            <input name="ignorar" defaultValue={config.ignorar.join(", ")} placeholder="infantil, menina" className={estiloCampo} />
          </Campo>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="diario" defaultChecked={config.diario} className="size-4 accent-emerald-600" />
            Garimpar sozinho todo dia de manhã
          </label>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          name="acao"
          value="garimpar"
          disabled={rodando || !temApi}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
        >
          {rodando ? <LoaderCircle className="size-4 animate-spin" /> : <Pickaxe className="size-4" />}
          {rodando ? "Garimpando… (leva até 2 minutos)" : "Garimpar agora"}
        </button>
        <button
          name="acao"
          value="salvar"
          disabled={rodando}
          className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-medium text-zinc-600 ring-1 ring-zinc-200 hover:bg-zinc-50 disabled:opacity-60"
        >
          <Save className="size-4" /> Só salvar as escolhas
        </button>
        {estado.salvo && <span className="text-sm text-emerald-700">Escolhas salvas.</span>}
        {estado.erro && <span className="text-sm text-red-600">{estado.erro}</span>}
      </div>

      {r && (
        <p className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <b>Pronto em {r.segundos} s.</b> Olhei {r.vistos.toLocaleString("pt-BR")} produtos: {r.novos} novos e {r.atualizados} atualizados na sua lista.
          {Object.keys(r.ignorados).length > 0 && (
            <span className="block text-xs text-emerald-800/80">
              Ficaram de fora: {Object.entries(r.ignorados).map(([m, n]) => `${n} por ${m}`).join(", ")}.
            </span>
          )}
          {r.erros.length > 0 && <span className="block text-xs text-amber-700">Algumas buscas falharam na Shopee: {r.erros.length}. O resto foi gravado.</span>}
        </p>
      )}
    </form>
  );
}

function Campo({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-zinc-600">{rotulo}</span>
      {children}
    </label>
  );
}
