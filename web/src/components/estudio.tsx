"use client";

import { useEffect, useState, useTransition } from "react";
import {
  AlertTriangle,
  Check,
  Clapperboard,
  Hash,
  ImageIcon,
  LoaderCircle,
  MessageSquareText,
  Mic,
  PenLine,
  Plus,
  RefreshCw,
  Sparkles,
  WandSparkles,
  X,
  Zap,
} from "lucide-react";
import { AbrirReserva } from "@/components/abrir-reserva";
import { Copiar } from "@/components/copiar";
import { dataHora } from "@/lib/formato";
import { textoParaColar, type ProdutoReserva } from "@/lib/reserva";
import {
  DESTINOS,
  ESTILOS,
  TIPOS_VIDEO,
  limiteDoDestino,
  storyboardEmTexto,
  type Destino,
  type EstiloVisual,
  type ResultadoEstudio,
  type TipoVideo,
} from "@/lib/estudio/instrucoes";
import {
  gerarConteudo,
  refinarConteudo,
  sugerirParaEstudio,
  type Conteudo,
  type ResultadoAntigo,
  type SugestaoEstudio,
} from "@/lib/estudio/acoes";

const MODOS = {
  caprichado: { nome: "Caprichado", detalhe: "cerca de 1 min", icone: Sparkles },
  rapido: { nome: "Rápido", detalhe: "uns 10 segundos", icone: Zap },
} as const;
type Modo = keyof typeof MODOS;

const SUGESTOES_AJUSTE = [
  "Outro gancho na fala",
  "Produto num expositor giratório espelhado",
  "Mais close no produto",
  "Trocar o cenário",
  "Mostrar mais o produto em uso",
  "Fala mais curta",
  "Voz masculina",
];

const MAX_REFERENCIAS = 3;

/** Depois disso o Gemini deve estar lotado: sugere o reserva (o Rápido costuma levar uns 10 s; o Caprichado, 1 min). */
const DEMOROU = { caprichado: 75, rapido: 30 } as const;

/** Imagem de referência: reduz no navegador (até 1280 px, JPEG) para caber no envio. */
async function paraReferencia(arquivo: File): Promise<string> {
  const bitmap = await createImageBitmap(arquivo);
  const escala = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const canvas = Object.assign(document.createElement("canvas"), {
    width: Math.round(bitmap.width * escala),
    height: Math.round(bitmap.height * escala),
  });
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const qualidade of [0.85, 0.7, 0.55, 0.4]) {
    const url = canvas.toDataURL("image/jpeg", qualidade);
    if (url.length <= 1_000_000) return url;
  }
  throw new Error("Imagem grande demais.");
}

const NOTA_FLOW = "No Flow, uma geração faz até 15 s nos planos pagos do Google AI; no grátis, até 10 s (estenda a cena para completar).";

const nomeTipo = (t: string) => TIPOS_VIDEO[t as TipoVideo]?.nome ?? t;
const nomeEstilo = (e?: string) => (e ? (ESTILOS[e as EstiloVisual]?.nome ?? e) : null);
const destinoDe = (r: { destino?: string }): Destino => (r.destino === "google_flow" ? "google_flow" : "youtube_create");
const temStoryboard = (r: Conteudo["resultado"]): r is ResultadoEstudio & Conteudo["resultado"] =>
  Array.isArray((r as ResultadoEstudio).storyboard);

/** Relógio de segundos enquanto a IA trabalha. */
function useCronometro(ativo: boolean) {
  const [segundos, setSegundos] = useState(0);
  useEffect(() => {
    if (!ativo) return;
    const inicio = Date.now();
    const relogio = setInterval(() => setSegundos(Math.round((Date.now() - inicio) / 1000)), 1000);
    return () => {
      clearInterval(relogio);
      setSegundos(0);
    };
  }, [ativo]);
  return segundos;
}

export function Estudio({
  alvo,
  historico,
  reserva,
  ideia,
  sugestao: sugestaoInicial,
}: {
  alvo: { produtoId: string } | { viralSlug: string };
  historico: Conteudo[];
  /** textos do produto para levar ao Garimpeiro reserva (Claude) */
  reserva: ProdutoReserva;
  /** ideia de vídeo que veio da planilha: já entra no Pedido extra */
  ideia?: string;
  /** sugestão da IA já feita antes para este produto */
  sugestao?: SugestaoEstudio | null;
}) {
  const [tipo, setTipo] = useState<TipoVideo>("review");
  const [estilo, setEstilo] = useState<EstiloVisual>("ugc_caseiro");
  const [destino, setDestino] = useState<Destino>("youtube_create");
  const [modo, setModo] = useState<Modo>("caprichado");
  const [observacao, setObservacao] = useState(ideia ? `Ideia de vídeo: ${ideia}`.slice(0, 500) : "");
  const [pacotes, setPacotes] = useState(historico);
  const [erro, setErro] = useState("");
  const [gerando, iniciar] = useTransition();
  const segundos = useCronometro(gerando);
  const [sugestao, setSugestao] = useState(sugestaoInicial ?? null);
  const [erroSugestao, setErroSugestao] = useState("");
  const [sugerindo, iniciarSugestao] = useTransition();
  const segundosSugestao = useCronometro(sugerindo);
  const sugestaoEscolhida =
    sugestao !== null && tipo === sugestao.tipo && estilo === sugestao.estilo && modo === sugestao.modo && observacao.startsWith(sugestao.pedido_extra);

  function sugerir() {
    setErroSugestao("");
    iniciarSugestao(async () => {
      const r = await sugerirParaEstudio(alvo);
      if (r.ok) setSugestao(r.sugestao);
      else setErroSugestao(r.erro);
    });
  }

  function escolherSugestao(s: SugestaoEstudio) {
    setTipo(s.tipo);
    setEstilo(s.estilo);
    setModo(s.modo);
    setObservacao(s.pedido_extra.slice(0, 500));
  }

  const somarIdeia = (i: string) =>
    setObservacao((atual) => (atual.includes(i) ? atual : (atual ? `${atual.replace(/[.\s]+$/, "")}. ${i}` : i).slice(0, 500)));

  function gerar() {
    setErro("");
    iniciar(async () => {
      const r = await gerarConteudo({ ...alvo, tipo, estilo, destino, modo, observacao: observacao || undefined });
      if (r.ok) setPacotes((atual) => [r.conteudo, ...atual]);
      else setErro(r.erro);
    });
  }

  const novaVersao = (c: Conteudo) => setPacotes((atual) => [c, ...atual]);

  return (
    <section id="estudio" className="scroll-mt-20 space-y-6">
      <div className="space-y-5 rounded-3xl bg-white p-5 ring-1 ring-zinc-200 sm:p-6">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="size-5 text-emerald-600" />
            <h2 className="text-lg font-semibold">Estúdio de IA</h2>
          </div>
          <p className="mt-1 text-sm text-zinc-500">
            Primeiro sai o storyboard em 6 quadros, no estilo que você escolher. Os prompts são escritos a partir dele. Depois é só
            pedir ajustes.
          </p>
        </div>

        <CaixaSugestao
          sugestao={sugestao}
          sugerindo={sugerindo}
          segundos={segundosSugestao}
          erro={erroSugestao}
          escolhida={sugestaoEscolhida}
          observacao={observacao}
          onSugerir={sugerir}
          onEscolher={escolherSugestao}
          onSomarIdeia={somarIdeia}
        />

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-zinc-700">Tipo de vídeo</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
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

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-zinc-700">Estilo visual</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {(Object.keys(ESTILOS) as EstiloVisual[]).map((e) => (
              <button
                key={e}
                type="button"
                onClick={() => setEstilo(e)}
                aria-pressed={estilo === e}
                className={`rounded-2xl px-3 py-2.5 text-left ring-1 transition ${
                  estilo === e ? "bg-violet-50 ring-2 ring-violet-600" : "bg-white ring-zinc-200 hover:ring-zinc-300"
                }`}
              >
                <span className="block text-sm font-semibold">{ESTILOS[e].nome}</span>
                <span className="mt-0.5 block text-xs leading-snug text-zinc-500">{ESTILOS[e].resumo}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-zinc-700">Onde você vai gerar o vídeo</legend>
          <SeletorDestino destino={destino} setDestino={setDestino} />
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
          <SeletorModo modo={modo} setModo={setModo} />
          <button
            type="button"
            onClick={gerar}
            disabled={gerando}
            className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 font-semibold text-white hover:bg-emerald-700 disabled:cursor-wait disabled:opacity-70"
          >
            {gerando ? <LoaderCircle className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
            {gerando ? `Criando… ${segundos}s` : "Criar storyboard e prompts"}
          </button>
        </div>

        {gerando && modo === "caprichado" && (
          <p className="text-sm text-zinc-500">O modo Caprichado leva por volta de 1 minuto. Pode deixar esta página aberta.</p>
        )}
        {erro && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{erro}</p>}
        <AbrirReserva
          texto={textoParaColar(reserva, { tipo, estilo, destino, observacao })}
          motivo={
            erro
              ? "Dá para fazer este pacote agora com o Claude."
              : gerando && segundos >= DEMOROU[modo]
                ? "Está demorando mais que o normal. Se preferir, faça com o Claude."
                : undefined
          }
        />
      </div>

      {pacotes.map((c, i) =>
        temStoryboard(c.resultado) ? (
          <Pacote key={c.id} conteudo={c} resultado={c.resultado} aberto={i === 0} onNovaVersao={novaVersao} />
        ) : (
          <PacoteAntigo key={c.id} conteudo={c} resultado={c.resultado as ResultadoAntigo} />
        ),
      )}
    </section>
  );
}

function CaixaSugestao(props: {
  sugestao: SugestaoEstudio | null;
  sugerindo: boolean;
  segundos: number;
  erro: string;
  escolhida: boolean;
  observacao: string;
  onSugerir: () => void;
  onEscolher: (s: SugestaoEstudio) => void;
  onSomarIdeia: (ideia: string) => void;
}) {
  const s = props.sugestao;
  const botaoSugerir = (
    <button
      type="button"
      onClick={props.onSugerir}
      disabled={props.sugerindo}
      className={
        s
          ? "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-zinc-600 hover:bg-white disabled:cursor-wait"
          : "flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-600 disabled:cursor-wait disabled:opacity-70"
      }
    >
      {props.sugerindo ? (
        <LoaderCircle className="size-4 animate-spin" />
      ) : s ? (
        <RefreshCw className="size-3.5" />
      ) : (
        <WandSparkles className="size-4" />
      )}
      {props.sugerindo ? `Lendo o produto… ${props.segundos}s` : s ? "Sugerir de novo" : "Sugerir as melhores opções"}
    </button>
  );

  return (
    <div className="rounded-2xl bg-amber-50/70 p-4 ring-1 ring-amber-200">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-800">
            <WandSparkles className="size-4 text-amber-600" /> Sugestão da IA
          </h3>
          {!s && (
            <p className="mt-1 text-xs text-zinc-600">
              A IA lê o produto e as fotos e sugere o tipo de vídeo, o estilo e uma ideia de cena, inclusive coisas que não estão nas opções.
            </p>
          )}
        </div>
        {botaoSugerir}
      </div>

      {s && (
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap gap-1.5 text-xs">
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700 ring-1 ring-emerald-200">{nomeTipo(s.tipo)}</span>
            <span className="rounded-full bg-violet-50 px-2 py-0.5 text-violet-700 ring-1 ring-violet-200">{nomeEstilo(s.estilo)}</span>
            <span className="rounded-full bg-white px-2 py-0.5 text-zinc-600 ring-1 ring-zinc-200">{MODOS[s.modo].nome}</span>
          </div>
          {s.motivo && <p className="text-sm text-zinc-700">{s.motivo}</p>}
          {s.pedido_extra && (
            <p className="rounded-xl bg-white px-3 py-2 text-sm text-zinc-700 ring-1 ring-amber-200">
              <span className="font-medium text-zinc-800">Ideia de cena: </span>
              {s.pedido_extra}
            </p>
          )}
          {s.ideias.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-zinc-600">Mais ideias (toque para somar ao pedido extra):</p>
              <div className="flex flex-wrap gap-1.5">
                {s.ideias.map((i) => {
                  const somada = props.observacao.includes(i);
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => props.onSomarIdeia(i)}
                      disabled={somada}
                      className="flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-left text-xs text-zinc-700 ring-1 ring-zinc-200 hover:ring-amber-500 disabled:opacity-60"
                    >
                      {somada ? <Check className="size-3 text-emerald-600" /> : <Plus className="size-3" />}
                      {i}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => props.onEscolher(s)}
            disabled={props.escolhida}
            className="flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-600 disabled:bg-emerald-600 disabled:opacity-100"
          >
            {props.escolhida ? <Check className="size-4" /> : <WandSparkles className="size-4" />}
            {props.escolhida ? "Sugestão escolhida" : "Escolher sugestão"}
          </button>
        </div>
      )}
      {props.erro && <p className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{props.erro}</p>}
    </div>
  );
}

function SeletorDestino({ destino, setDestino }: { destino: Destino; setDestino: (d: Destino) => void }) {
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2 sm:max-w-xl">
        {(Object.keys(DESTINOS) as Destino[]).map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setDestino(d)}
            aria-pressed={destino === d}
            className={`rounded-2xl px-3 py-2.5 text-left ring-1 transition ${
              destino === d ? "bg-sky-50 ring-2 ring-sky-600" : "bg-white ring-zinc-200 hover:ring-zinc-300"
            }`}
          >
            <span className="block text-sm font-semibold">{DESTINOS[d].nome}</span>
            <span className="mt-0.5 block text-xs leading-snug text-zinc-500">{DESTINOS[d].resumo}</span>
          </button>
        ))}
      </div>
      {destino === "google_flow" && <p className="text-xs text-zinc-500">{NOTA_FLOW}</p>}
    </div>
  );
}

function SeletorModo({ modo, setModo }: { modo: Modo; setModo: (m: Modo) => void }) {
  return (
    <div className="inline-flex rounded-xl bg-zinc-100 p-1" role="group" aria-label="Modo">
      {(Object.keys(MODOS) as Modo[]).map((m) => {
        const Icone = MODOS[m].icone;
        return (
          <button
            key={m}
            type="button"
            onClick={() => setModo(m)}
            aria-pressed={modo === m}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm ${modo === m ? "bg-white font-medium shadow-sm" : "text-zinc-600"}`}
          >
            <Icone className="size-4" />
            {MODOS[m].nome}
            <span className="hidden text-xs text-zinc-400 xl:inline">· {MODOS[m].detalhe}</span>
          </button>
        );
      })}
    </div>
  );
}

function Pacote({
  conteudo,
  resultado: r,
  aberto,
  onNovaVersao,
}: {
  conteudo: Conteudo;
  resultado: ResultadoEstudio & Conteudo["resultado"];
  aberto: boolean;
  onNovaVersao: (c: Conteudo) => void;
}) {
  const varios = r.prompts_video.length > 1;
  const destino = destinoDe(r);
  const limite = limiteDoDestino(destino);
  return (
    <details open={aberto} className="group rounded-3xl bg-white ring-1 ring-zinc-200">
      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-x-3 gap-y-1 px-5 py-4 sm:px-6">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{r.titulo || nomeTipo(conteudo.tipo_video)}</span>
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700">{nomeTipo(conteudo.tipo_video)}</span>
          {nomeEstilo(r.estilo) && <span className="rounded-full bg-violet-50 px-2 py-0.5 text-xs text-violet-700">{nomeEstilo(r.estilo)}</span>}
          <span className="rounded-full bg-sky-50 px-2 py-0.5 text-xs text-sky-700">{DESTINOS[destinoDe(r)].nome}</span>
          {(r.versao ?? 1) > 1 && <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-zinc-600">versão {r.versao}</span>}
        </span>
        <span className="text-xs text-zinc-500">
          {dataHora.format(new Date(conteudo.criado_em))}
          {conteudo.modelo?.includes("lite") ? " · rápido" : " · caprichado"}
        </span>
      </summary>

      <div className="space-y-7 border-t border-zinc-100 px-5 py-5 sm:px-6">
        {r.pedido_ajuste && (
          <p className="flex gap-2 rounded-xl bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-600">
            <PenLine className="mt-0.5 size-4 shrink-0" /> Ajuste pedido: “{r.pedido_ajuste}”
            {r.referencias ? ` + ${r.referencias} ${r.referencias === 1 ? "imagem" : "imagens"} de referência` : ""}
          </p>
        )}
        {((r.avisos && r.avisos.length > 0) || r.observacoes) && (
          <div className="flex gap-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <div className="space-y-1">
              {r.observacoes && <p>{r.observacoes}</p>}
              {r.avisos && r.avisos.length > 0 && <p>Confira antes de usar: {r.avisos.join(" ")}</p>}
            </div>
          </div>
        )}

        <div className="grid gap-3 lg:grid-cols-[1fr_auto]">
          <p className="text-sm leading-relaxed text-zinc-700">{r.conceito}</p>
          {r.texto_tela && (
            <p className="h-fit w-fit rounded-lg bg-zinc-900 px-2.5 py-1 text-xs font-semibold text-white" title="Texto para pôr no topo do vídeo">
              {r.texto_tela}
            </p>
          )}
        </div>

        <Bloco icone={Mic} titulo="Narração" acao={<Copiar texto={r.fala} rotulo="Fala" />}>
          <div className="rounded-2xl bg-zinc-50 p-4 text-sm ring-1 ring-zinc-200">
            <p>“{r.fala}”</p>
            {r.fala_reserva && <p className="mt-1.5 text-xs text-zinc-500">Reserva: “{r.fala_reserva}”</p>}
          </div>
        </Bloco>

        <Bloco icone={Clapperboard} titulo="Storyboard" acao={<Copiar texto={storyboardEmTexto(r)} rotulo="Copiar storyboard" />}>
          <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {r.storyboard.map((q) => (
              <li key={q.numero} className="flex flex-col gap-2 rounded-2xl bg-zinc-50 p-4 ring-1 ring-zinc-200">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <span className="grid size-6 place-items-center rounded-full bg-zinc-900 text-xs font-semibold text-white">{q.numero}</span>
                    <span className="text-xs font-medium text-emerald-700">{q.tempo}</span>
                  </span>
                  {varios && <span className="text-[11px] text-zinc-400">clipe {q.clipe}</span>}
                </div>
                <p className="text-sm leading-relaxed text-zinc-800">{q.acao}</p>
                <dl className="grid gap-1 text-xs text-zinc-600">
                  <Linha rotulo="Plano">{q.enquadramento}</Linha>
                  <Linha rotulo="Câmera">{q.camera}</Linha>
                  <Linha rotulo="Cenário">{q.cenario}</Linha>
                  <Linha rotulo="Luz">{q.luz_cor}</Linha>
                  <Linha rotulo="Som">{q.som}</Linha>
                </dl>
                {q.fala && <p className="mt-auto rounded-xl bg-white px-3 py-2 text-xs italic text-zinc-700 ring-1 ring-zinc-200">“{q.fala}”</p>}
              </li>
            ))}
          </ol>
        </Bloco>

        <Bloco icone={ImageIcon} titulo="Imagem do storyboard" acao={<Copiar texto={r.prompt_storyboard_imagem} />}>
          <p className="text-xs text-zinc-500">
            Cole este prompt no ChatGPT ou no app do Gemini junto com a foto do produto para gerar a imagem com os 6 quadros. Depois use essa
            imagem como referência no YouTube Create.
          </p>
          <p className="whitespace-pre-wrap rounded-2xl bg-zinc-50 p-4 font-mono text-xs leading-relaxed text-zinc-800 ring-1 ring-zinc-200">
            {r.prompt_storyboard_imagem}
          </p>
        </Bloco>

        <Bloco
          icone={Sparkles}
          titulo={`${varios ? "Prompts de vídeo, 2 clipes" : "Prompt de vídeo"} para o ${DESTINOS[destino].nome} (inglês, 9:16)`}
        >
          {r.usou_foto === false ? (
            <p className="text-xs text-amber-700">
              Sem foto do produto: os prompts saíram só pelo texto. Envie as fotos do anúncio em “Fotos do anúncio” para o vídeo sair igual.
            </p>
          ) : r.fotos_usadas ? (
            <p className="text-xs text-zinc-500">
              Feito olhando {r.fotos_usadas} {r.fotos_usadas === 1 ? "foto" : "fotos"} do anúncio
              {r.usou_ficha ? " e a ficha visual" : ""}. Anexe as mesmas fotos no gerador de vídeo.
            </p>
          ) : null}
          <div className={`grid gap-3 ${varios ? "lg:grid-cols-2" : ""}`}>
            {r.prompts_video.map((p) => (
              <article key={p.clipe} className="flex flex-col rounded-2xl bg-zinc-50 p-4 ring-1 ring-zinc-200">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="text-sm font-semibold">
                    {varios ? `Clipe ${p.clipe} · ` : ""}
                    {p.duracao}
                  </h4>
                  <Copiar texto={p.prompt} />
                </div>
                <p className="mt-3 flex-1 whitespace-pre-wrap rounded-xl bg-white p-3 font-mono text-xs leading-relaxed text-zinc-800 ring-1 ring-zinc-200">
                  {p.prompt}
                </p>
                <p className={`mt-1.5 text-right text-[11px] ${p.prompt.length > limite ? "font-semibold text-red-600" : "text-zinc-400"}`}>
                  {p.prompt.length}/{limite} caracteres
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

        <LegendaHashtags legenda={r.legenda} hashtags={r.hashtags} />

        <Refinar conteudoId={conteudo.id} destinoAtual={destino} onNovaVersao={onNovaVersao} />
      </div>
    </details>
  );
}

function Refinar({
  conteudoId,
  destinoAtual,
  onNovaVersao,
}: {
  conteudoId: string;
  destinoAtual: Destino;
  onNovaVersao: (c: Conteudo) => void;
}) {
  const [pedido, setPedido] = useState("");
  const [referencias, setReferencias] = useState<string[]>([]);
  const [destino, setDestino] = useState<Destino>(destinoAtual);
  const trocouDestino = destino !== destinoAtual;
  const [modo, setModo] = useState<Modo>("rapido");
  const [erro, setErro] = useState("");
  const [refinando, iniciar] = useTransition();
  const segundos = useCronometro(refinando);

  function refinar() {
    setErro("");
    iniciar(async () => {
      const r = await refinarConteudo({ conteudoId, pedido, destino, modo, referencias });
      if (r.ok) {
        setPedido("");
        setReferencias([]);
        onNovaVersao(r.conteudo);
        document.getElementById("estudio")?.scrollIntoView({ behavior: "smooth" });
      } else setErro(r.erro);
    });
  }

  async function anexar(arquivos: File[]) {
    const imagens = arquivos.filter((a) => a.type.startsWith("image/")).slice(0, MAX_REFERENCIAS - referencias.length);
    if (!imagens.length) return;
    setErro("");
    try {
      const novas = await Promise.all(imagens.map(paraReferencia));
      setReferencias((atual) => [...atual, ...novas].slice(0, MAX_REFERENCIAS));
    } catch {
      setErro("Não consegui abrir essa imagem. Tente outra (JPG, PNG ou WebP).");
    }
  }

  return (
    <div className="space-y-3 rounded-2xl bg-emerald-50/60 p-4 ring-1 ring-emerald-100">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-800">
        <PenLine className="size-4 text-emerald-600" /> Refinar
      </h3>
      <p className="text-xs text-zinc-600">
        Diga o que mudar ou troque onde vai gerar. Sai uma nova versão do storyboard e dos prompts, e esta continua guardada.
      </p>
      <SeletorDestino destino={destino} setDestino={setDestino} />
      <div className="flex flex-wrap gap-1.5">
        {SUGESTOES_AJUSTE.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setPedido((atual) => (atual ? `${atual.replace(/[.\s]+$/, "")}. ${s}` : s))}
            className="rounded-full bg-white px-2.5 py-1 text-xs text-zinc-700 ring-1 ring-zinc-200 hover:ring-emerald-600"
          >
            + {s}
          </button>
        ))}
      </div>
      <textarea
        value={pedido}
        onChange={(e) => setPedido(e.target.value)}
        onPaste={(e) => {
          const arquivos = [...e.clipboardData.files];
          if (arquivos.some((a) => a.type.startsWith("image/"))) {
            e.preventDefault();
            anexar(arquivos);
          }
        }}
        maxLength={1000}
        rows={3}
        placeholder="Ex.: no quadro 1 quero a criança entediada no sofá; troca o gancho para algo de mãe para mãe; luz mais quente… (dá para colar uma imagem aqui)"
        className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
      />
      <div className="space-y-2">
        <p className="text-xs text-zinc-600">
          <span className="font-medium text-zinc-700">Imagens de referência</span> (opcional, até {MAX_REFERENCIAS}): um print de vídeo, uma
          pose, um cenário ou um suporte que você quer copiar. A IA usa só a ideia; o produto continua o do anúncio.
        </p>
        <div className="flex flex-wrap gap-2">
          {referencias.map((url, i) => (
            <div key={i} className="relative size-20 overflow-hidden rounded-xl bg-white ring-1 ring-zinc-200">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={`Referência ${i + 1}`} className="size-full object-cover" />
              <button
                type="button"
                onClick={() => setReferencias((atual) => atual.filter((_, j) => j !== i))}
                aria-label={`Tirar a referência ${i + 1}`}
                className="absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-white/90 text-zinc-700 shadow hover:text-red-600"
              >
                <X className="size-3.5" />
              </button>
            </div>
          ))}
          {referencias.length < MAX_REFERENCIAS && (
            <label className="grid size-20 cursor-pointer place-items-center rounded-xl border border-dashed border-zinc-300 bg-white text-center text-[11px] leading-tight text-zinc-500 hover:border-emerald-600 hover:text-emerald-700">
              <span className="flex flex-col items-center gap-1">
                <ImageIcon className="size-4" />
                Anexar imagem
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="sr-only"
                aria-label="Anexar imagem de referência"
                onChange={(e) => {
                  anexar([...(e.target.files ?? [])]);
                  e.target.value = "";
                }}
              />
            </label>
          )}
        </div>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SeletorModo modo={modo} setModo={setModo} />
        <button
          type="button"
          onClick={refinar}
          disabled={refinando || (pedido.trim().length < 3 && !trocouDestino && !referencias.length)}
          className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
        >
          {refinando ? <LoaderCircle className="size-4 animate-spin" /> : <PenLine className="size-4" />}
          {refinando
            ? `Refinando… ${segundos}s`
            : trocouDestino && !pedido.trim() && !referencias.length
              ? `Refazer para o ${DESTINOS[destino].nome}`
              : "Refinar"}
        </button>
      </div>
      {erro && <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{erro}</p>}
    </div>
  );
}

/** Pacotes gerados antes do storyboard: só os prompts, a legenda e as hashtags. */
function PacoteAntigo({ conteudo, resultado: r }: { conteudo: Conteudo; resultado: ResultadoAntigo }) {
  return (
    <details className="rounded-3xl bg-white ring-1 ring-zinc-200">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 sm:px-6">
        <span className="font-semibold">
          {nomeTipo(conteudo.tipo_video)} <span className="text-xs font-normal text-zinc-400">· formato antigo</span>
        </span>
        <span className="text-xs text-zinc-500">{dataHora.format(new Date(conteudo.criado_em))}</span>
      </summary>
      <div className="space-y-5 border-t border-zinc-100 px-5 py-5 sm:px-6">
        <div className="grid gap-3 lg:grid-cols-3">
          {r.prompts_video.map((p, i) => (
            <article key={i} className="rounded-2xl bg-zinc-50 p-4 ring-1 ring-zinc-200">
              <div className="flex items-start justify-between gap-2">
                <h4 className="text-sm font-semibold">
                  {i + 1}. {p.titulo}
                </h4>
                <Copiar texto={p.prompt} />
              </div>
              <p className="mt-3 whitespace-pre-wrap rounded-xl bg-white p-3 font-mono text-xs leading-relaxed ring-1 ring-zinc-200">{p.prompt}</p>
            </article>
          ))}
        </div>
        <LegendaHashtags legenda={r.legenda} hashtags={r.hashtags} />
      </div>
    </details>
  );
}

function LegendaHashtags({ legenda, hashtags }: { legenda: string; hashtags: ResultadoEstudio["hashtags"] }) {
  const todas = [...hashtags.principais, ...hashtags.nicho, ...hashtags.descoberta];
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Bloco icone={MessageSquareText} titulo="Legenda" acao={<Copiar texto={legenda} />}>
        <p className="whitespace-pre-wrap rounded-2xl bg-zinc-50 p-4 text-sm leading-relaxed ring-1 ring-zinc-200">{legenda}</p>
      </Bloco>

      <Bloco icone={Hash} titulo="Hashtags" acao={<Copiar texto={todas.map((h) => `#${h}`).join(" ")} rotulo="Copiar todas" />}>
        <div className="space-y-3 rounded-2xl bg-zinc-50 p-4 ring-1 ring-zinc-200">
          {(
            [
              ["Principais", hashtags.principais],
              ["Nicho", hashtags.nicho],
              ["Descoberta", hashtags.descoberta],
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
          <p className="border-t border-zinc-200 pt-3 text-xs leading-relaxed text-zinc-600">{hashtags.estrategia}</p>
        </div>
      </Bloco>
    </div>
  );
}

function Linha({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  if (!children) return null;
  return (
    <div className="flex gap-1.5">
      <dt className="w-14 shrink-0 font-medium text-zinc-400">{rotulo}</dt>
      <dd>{children}</dd>
    </div>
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

