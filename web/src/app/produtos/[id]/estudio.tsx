"use client";

import { useEffect, useState, useTransition } from "react";
import { AlertTriangle, Clapperboard, Hash, LoaderCircle, MessageSquareText, ScrollText, Sparkles, Zap } from "lucide-react";
import { Copiar } from "@/components/copiar";
import { LIMITE_PROMPT, TIPOS_VIDEO, type TipoVideo } from "@/lib/estudio/instrucoes";
import { gerarConteudo, type Conteudo } from "./actions";

const MODOS = {
  caprichado: { nome: "Caprichado", detalhe: "melhor texto · cerca de 1 min", icone: Sparkles },
  rapido: { nome: "Rápido", detalhe: "uns 5 segundos", icone: Zap },
} as const;

const dataHora = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
const nomeTipo = (t: string) => TIPOS_VIDEO[t as TipoVideo]?.nome ?? t;

export function Estudio({ produtoId, historico }: { produtoId: string; historico: Conteudo[] }) {
  const [tipo, setTipo] = useState<TipoVideo>("review");
  const [modo, setModo] = useState<keyof typeof MODOS>("caprichado");
  const [observacao, setObservacao] = useState("");
  const [pacotes, setPacotes] = useState(historico);
  const [erro, setErro] = useState("");
  const [gerando, iniciar] = useTransition();
  const [segundos, setSegundos] = useState(0);

  useEffect(() => {
    if (!gerando) return;
    const relogio = setInterval(() => setSegundos((s) => s + 1), 1000);
    return () => clearInterval(relogio);
  }, [gerando]);

  function gerar() {
    setErro("");
    setSegundos(0);
    iniciar(async () => {
      const r = await gerarConteudo({ produtoId, tipo, modo, observacao: observacao || undefined });
      if (r.ok) setPacotes((atual) => [r.conteudo, ...atual]);
      else setErro(r.erro);
    });
  }

  return (
    <section className="space-y-6">
      <div className="space-y-5 rounded-3xl bg-white p-5 ring-1 ring-zinc-200 sm:p-6">
        <div className="flex items-center gap-2">
          <Sparkles className="size-5 text-emerald-600" />
          <h2 className="text-lg font-semibold">Estúdio de IA</h2>
        </div>

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-zinc-700">Tipo de vídeo</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {(Object.keys(TIPOS_VIDEO) as TipoVideo[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTipo(t)}
                aria-pressed={tipo === t}
                className={`rounded-2xl px-3 py-2.5 text-left ring-1 transition ${
                  tipo === t ? "bg-emerald-50 ring-2 ring-emerald-600" : "bg-white ring-zinc-200 hover:ring-zinc-300"
                }`}
              >
                <span className="block text-sm font-semibold">{TIPOS_VIDEO[t].nome}</span>
                <span className="mt-0.5 block text-xs leading-snug text-zinc-500">{TIPOS_VIDEO[t].resumo}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <label className="block">
          <span className="mb-2 block text-sm font-medium text-zinc-700">
            Pedido extra <span className="font-normal text-zinc-400">(opcional)</span>
          </span>
          <input
            value={observacao}
            onChange={(e) => setObservacao(e.target.value)}
            maxLength={500}
            placeholder="Ex.: mostrar na cozinha à noite, voz masculina, focar na cor rosa…"
            className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
          />
        </label>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex rounded-xl bg-zinc-100 p-1" role="group" aria-label="Modo">
            {(Object.keys(MODOS) as (keyof typeof MODOS)[]).map((m) => {
              const Icone = MODOS[m].icone;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => setModo(m)}
                  aria-pressed={modo === m}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm ${
                    modo === m ? "bg-white font-medium shadow-sm" : "text-zinc-600"
                  }`}
                >
                  <Icone className="size-4" />
                  {MODOS[m].nome}
                  <span className="hidden text-xs text-zinc-400 md:inline">· {MODOS[m].detalhe.split("·").pop()}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={gerar}
            disabled={gerando}
            className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 font-semibold text-white hover:bg-emerald-700 disabled:cursor-wait disabled:opacity-70"
          >
            {gerando ? <LoaderCircle className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
            {gerando ? `Gerando… ${segundos}s` : "Gerar com IA"}
          </button>
        </div>

        {gerando && modo === "caprichado" && (
          <p className="text-sm text-zinc-500">O modo Caprichado leva por volta de 1 minuto. Pode deixar esta página aberta.</p>
        )}
        {erro && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{erro}</p>}
      </div>

      {pacotes.map((c, i) => (
        <Pacote key={c.id} conteudo={c} aberto={i === 0} />
      ))}
    </section>
  );
}

function Pacote({ conteudo, aberto }: { conteudo: Conteudo; aberto: boolean }) {
  const r = conteudo.resultado;
  const hashtags = [...r.hashtags.principais, ...r.hashtags.nicho, ...r.hashtags.descoberta];
  return (
    <details open={aberto} className="group rounded-3xl bg-white ring-1 ring-zinc-200">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 sm:px-6">
        <span className="font-semibold">{nomeTipo(conteudo.tipo_video)}</span>
        <span className="text-xs text-zinc-500">
          {dataHora.format(new Date(conteudo.criado_em))}
          {conteudo.modelo?.includes("lite") ? " · rápido" : " · caprichado"}
        </span>
      </summary>

      <div className="space-y-7 border-t border-zinc-100 px-5 py-5 sm:px-6">
        {r.avisos && r.avisos.length > 0 && (
          <div className="flex gap-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <div>
              Confira antes de usar: {r.avisos.join(" ")}
            </div>
          </div>
        )}

        <Bloco icone={Clapperboard} titulo="Prompts de vídeo (inglês, 9:16)">
          {r.usou_foto === false && (
            <p className="text-xs text-zinc-500">A foto do produto não pôde ser lida; os prompts saíram só pelo texto do anúncio.</p>
          )}
          <div className="grid gap-3 lg:grid-cols-3">
            {r.prompts_video.map((p, i) => (
              <article key={i} className="flex flex-col rounded-2xl bg-zinc-50 p-4 ring-1 ring-zinc-200">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="text-sm font-semibold">
                    {i + 1}. {p.titulo}
                  </h4>
                  <Copiar texto={p.prompt} />
                </div>
                <p className="mt-1 text-xs text-zinc-500">
                  {p.duracao} · 1º segundo: {p.primeiro_segundo}
                </p>
                <p className="mt-3 flex-1 whitespace-pre-wrap rounded-xl bg-white p-3 font-mono text-xs leading-relaxed text-zinc-800 ring-1 ring-zinc-200">
                  {p.prompt}
                </p>
                <p className={`mt-1.5 text-right text-[11px] ${p.prompt.length > LIMITE_PROMPT ? "font-semibold text-red-600" : "text-zinc-400"}`}>
                  {p.prompt.length}/{LIMITE_PROMPT} caracteres
                </p>
                {p.conferir?.length > 0 && (
                  <details className="mt-2 text-xs text-zinc-600">
                    <summary className="cursor-pointer font-medium">Conferir no vídeo gerado</summary>
                    <ul className="mt-1.5 list-disc space-y-0.5 pl-4">
                      {p.conferir.map((c, j) => (
                        <li key={j}>{c}</li>
                      ))}
                    </ul>
                  </details>
                )}
              </article>
            ))}
          </div>
        </Bloco>

        <Bloco icone={ScrollText} titulo="Roteiros curtos">
          <div className="grid gap-3 lg:grid-cols-3">
            {r.roteiros.map((s, i) => {
              const textoCompleto = [
                `Texto na tela: ${s.texto_tela}`,
                ...s.cenas.map((c) => `${c.tempo} — ${c.acao}`),
                `Narração: ${s.fala}`,
                `Reserva: ${s.fala_reserva}`,
              ].join("\n");
              return (
                <article key={i} className="rounded-2xl bg-zinc-50 p-4 ring-1 ring-zinc-200">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-sm font-semibold">
                      {i + 1}. {s.titulo}
                    </h4>
                    <Copiar texto={textoCompleto} />
                  </div>
                  <p className="mt-2 inline-block rounded-lg bg-zinc-900 px-2 py-1 text-xs font-semibold text-white">{s.texto_tela}</p>
                  <ol className="mt-3 space-y-1.5 text-sm">
                    {s.cenas.map((c, j) => (
                      <li key={j} className="flex gap-2">
                        <span className="w-14 shrink-0 text-xs font-medium text-emerald-700">{c.tempo}</span>
                        <span className="text-zinc-700">{c.acao}</span>
                      </li>
                    ))}
                  </ol>
                  <div className="mt-3 rounded-xl bg-white p-3 text-sm ring-1 ring-zinc-200">
                    <div className="flex items-start justify-between gap-2">
                      <p>“{s.fala}”</p>
                      <Copiar texto={s.fala} rotulo="Fala" />
                    </div>
                    <p className="mt-1.5 text-xs text-zinc-500">Reserva: “{s.fala_reserva}”</p>
                  </div>
                </article>
              );
            })}
          </div>
        </Bloco>

        <div className="grid gap-5 lg:grid-cols-2">
          <Bloco icone={MessageSquareText} titulo="Legenda" acao={<Copiar texto={r.legenda} />}>
            <p className="whitespace-pre-wrap rounded-2xl bg-zinc-50 p-4 text-sm leading-relaxed ring-1 ring-zinc-200">{r.legenda}</p>
          </Bloco>

          <Bloco icone={Hash} titulo="Hashtags" acao={<Copiar texto={hashtags.map((h) => `#${h}`).join(" ")} rotulo="Copiar todas" />}>
            <div className="space-y-3 rounded-2xl bg-zinc-50 p-4 ring-1 ring-zinc-200">
              {(
                [
                  ["Principais", r.hashtags.principais],
                  ["Nicho", r.hashtags.nicho],
                  ["Descoberta", r.hashtags.descoberta],
                ] as const
              ).map(([nome, lista]) => (
                <div key={nome}>
                  <p className="mb-1 text-xs font-medium text-zinc-500">{nome}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {lista.map((h) => (
                      <span key={h} className="rounded-full bg-white px-2.5 py-1 text-xs ring-1 ring-zinc-200">
                        #{h}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
              <p className="border-t border-zinc-200 pt-3 text-xs leading-relaxed text-zinc-600">{r.hashtags.estrategia}</p>
            </div>
          </Bloco>
        </div>
      </div>
    </details>
  );
}

function Bloco(props: { icone: typeof Sparkles; titulo: string; acao?: React.ReactNode; children: React.ReactNode }) {
  const Icone = props.icone;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-800">
          <Icone className="size-4 text-emerald-600" />
          {props.titulo}
        </h3>
        {props.acao}
      </div>
      {props.children}
    </div>
  );
}
