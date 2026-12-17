"use client";

import { useRef, useState, useTransition, type ClipboardEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, Eye, ImagePlus, LoaderCircle, RefreshCw, Star, Trash2 } from "lucide-react";
import {
  adicionarFoto,
  lerFotos,
  removerFoto,
  salvarDescricao,
  salvarFicha,
  usarComoCapa,
  type EstadoFotos,
  type RespostaFotos,
} from "@/app/(app)/produtos/[id]/fotos-acoes";

const MAX_FOTOS = 10;

/** Reduz a foto no navegador (até 1600 px, JPG) para caber no envio e ler rápido. Também converte AVIF/WebP/HEIC que o navegador abrir. */
async function comprimir(arquivo: File): Promise<File> {
  const bitmap = await createImageBitmap(arquivo);
  const escala = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = Object.assign(document.createElement("canvas"), {
    width: Math.round(bitmap.width * escala),
    height: Math.round(bitmap.height * escala),
  });
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // PNG transparente vira fundo branco, não preto
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const qualidade of [0.88, 0.78, 0.65, 0.5]) {
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", qualidade));
    if (blob && blob.size <= 1_900_000) return new File([blob], "foto.jpg", { type: "image/jpeg" });
  }
  throw new Error("Foto grande demais.");
}

export function FotosProduto({
  produtoId,
  inicial,
  descricao: descricaoInicial,
}: {
  produtoId: string;
  inicial: EstadoFotos;
  descricao: string | null;
}) {
  const router = useRouter();
  const entrada = useRef<HTMLInputElement>(null);
  const [estado, setEstado] = useState(inicial);
  const [aviso, setAviso] = useState("");
  const [enviando, setEnviando] = useState<{ feitas: number; total: number } | null>(null);
  const [lendo, setLendo] = useState(false);
  const [pendente, iniciar] = useTransition();
  const [descricao, setDescricao] = useState(descricaoInicial ?? "");
  const [descricaoSalva, setDescricaoSalva] = useState(descricaoInicial ?? "");
  const [ficha, setFicha] = useState({ texto: inicial.ficha?.texto ?? "", frase_en: inicial.ficha?.frase_en ?? "" });
  const [editando, setEditando] = useState(false);

  const ocupado = Boolean(enviando) || lendo || pendente;
  const fichaAtual = estado.ficha;
  const desatualizada =
    fichaAtual && !fichaAtual.editada && (fichaAtual.fotos.length !== estado.fotos.length || fichaAtual.fotos.some((f, i) => f !== estado.fotos[i]));

  function aplicar(r: RespostaFotos) {
    if (!r.ok) {
      setAviso(r.erro);
      return false;
    }
    setEstado({ fotos: r.fotos, capa: r.capa, ficha: r.ficha });
    setFicha({ texto: r.ficha?.texto ?? "", frase_en: r.ficha?.frase_en ?? "" });
    return true;
  }

  async function ler() {
    setLendo(true);
    setAviso("");
    try {
      if (aplicar(await lerFotos(produtoId))) router.refresh(); // o botão do reserva leva a ficha nova
    } catch {
      setAviso("Falhou a conexão. Tente de novo.");
    } finally {
      setLendo(false);
    }
  }

  async function enviar(lista: File[]) {
    const imagens = lista.filter((f) => f.type.startsWith("image/"));
    if (!imagens.length) return setAviso("Escolha arquivos de imagem.");
    const vagas = MAX_FOTOS - estado.fotos.length;
    if (vagas <= 0) return setAviso(`Cabem até ${MAX_FOTOS} fotos. Tire alguma antes de enviar mais.`);
    const fila = imagens.slice(0, vagas);
    setAviso(imagens.length > vagas ? `Só cabiam mais ${vagas}; enviei as primeiras.` : "");
    let enviou = false;
    setEnviando({ feitas: 0, total: fila.length });
    for (const [i, arquivo] of fila.entries()) {
      try {
        const form = new FormData();
        form.set("foto", await comprimir(arquivo));
        if (aplicar(await adicionarFoto(produtoId, form))) enviou = true;
      } catch {
        setAviso(`Não consegui abrir “${arquivo.name}”. Salve como JPG ou PNG e tente de novo.`);
      }
      setEnviando({ feitas: i + 1, total: fila.length });
    }
    setEnviando(null);
    if (enviou) {
      router.refresh();
      await ler(); // a IA já lê as fotos novas
    }
  }

  function colar(e: ClipboardEvent) {
    const arquivos = Array.from(e.clipboardData.files);
    if (!arquivos.length) return;
    e.preventDefault();
    if (!ocupado) enviar(arquivos);
  }

  const acao = (fn: () => Promise<RespostaFotos>) =>
    iniciar(async () => {
      setAviso("");
      if (aplicar(await fn())) router.refresh();
    });

  return (
    <section
      className="space-y-4 rounded-3xl bg-white p-4 ring-1 ring-zinc-200 sm:p-5"
      onPaste={colar}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (!ocupado) enviar(Array.from(e.dataTransfer.files));
      }}
    >
      <div>
        <h2 className="flex items-center gap-2 font-semibold">
          <ImagePlus className="size-5 text-emerald-600" /> Fotos do anúncio
        </h2>
        <p className="mt-1 text-sm text-zinc-500">
          Para o vídeo sair igual ao produto, o app precisa das fotos do anúncio. O jeito mais fácil: abra o produto na Shopee e clique em{" "}
          <b className="font-medium text-zinc-700">Capturar</b> na extensão — as fotos e a descrição vêm sozinhas. Ou salve as fotos e envie
          aqui (até {MAX_FOTOS}; a primeira é a capa). A IA lê as fotos e anota cores, material e detalhes; o Estúdio escreve os prompts
          olhando para elas.
        </p>
      </div>

      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-6">
        {estado.fotos.map((url) => (
          <figure key={url} className="group relative aspect-square overflow-hidden rounded-xl bg-white ring-1 ring-zinc-200">
            {/* eslint-disable-next-line @next/next/no-img-element -- fotos do Supabase e da Shopee */}
            <img src={url} alt="" className="size-full object-contain" referrerPolicy="no-referrer" />
            {url === estado.capa && (
              <span className="absolute left-1 top-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white">capa</span>
            )}
            <div className="absolute inset-x-1 bottom-1 flex justify-end gap-1">
              {url !== estado.capa && (
                <button
                  type="button"
                  title="Usar como capa"
                  disabled={ocupado}
                  onClick={() => acao(() => usarComoCapa(produtoId, url))}
                  className="rounded-lg bg-white/90 p-1.5 text-zinc-700 shadow ring-1 ring-zinc-200 hover:bg-white disabled:opacity-50"
                >
                  <Star className="size-3.5" />
                </button>
              )}
              <button
                type="button"
                title="Tirar foto"
                disabled={ocupado}
                onClick={() => acao(() => removerFoto(produtoId, url))}
                className="rounded-lg bg-white/90 p-1.5 text-red-600 shadow ring-1 ring-zinc-200 hover:bg-white disabled:opacity-50"
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
          </figure>
        ))}
        {estado.fotos.length < MAX_FOTOS && (
          <button
            type="button"
            onClick={() => entrada.current?.click()}
            disabled={ocupado}
            className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-zinc-300 text-xs font-medium text-zinc-500 hover:border-emerald-500 hover:text-emerald-700 disabled:opacity-60"
          >
            {enviando ? <LoaderCircle className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
            {enviando ? `${enviando.feitas} de ${enviando.total}` : "Adicionar fotos"}
          </button>
        )}
        <input
          ref={entrada}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            const arquivos = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (arquivos.length) enviar(arquivos);
          }}
        />
      </div>
      <p className="text-xs text-zinc-400">Também dá para arrastar as fotos para cá ou colar com Ctrl+V.</p>
      {aviso && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">{aviso}</p>}

      {(estado.fotos.length > 0 || fichaAtual) && (
        <div className="space-y-2 rounded-2xl bg-violet-50/60 p-3 ring-1 ring-violet-100 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-violet-900">
              <Eye className="size-4" /> O que a IA viu nas fotos
              {fichaAtual?.editada && <span className="font-normal text-violet-700">(corrigido por você)</span>}
            </h3>
            <div className="flex gap-2">
              {fichaAtual && !editando && (
                <button
                  type="button"
                  onClick={() => setEditando(true)}
                  disabled={ocupado}
                  className="rounded-lg bg-white px-2.5 py-1.5 text-xs font-medium ring-1 ring-violet-200 hover:bg-violet-50"
                >
                  Corrigir
                </button>
              )}
              <button
                type="button"
                onClick={ler}
                disabled={ocupado || !estado.fotos.length}
                className="flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-xs font-medium ring-1 ring-violet-200 hover:bg-violet-50 disabled:opacity-60"
              >
                {lendo ? <LoaderCircle className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
                {fichaAtual ? "Ler de novo" : "Ler as fotos"}
              </button>
            </div>
          </div>
          {lendo && <p className="text-xs text-violet-700">Lendo as fotos com o Gemini… leva uns 10 a 30 segundos.</p>}
          {desatualizada && !lendo && <p className="text-xs text-amber-700">As fotos mudaram desde a última leitura: o Estúdio lê de novo sozinho, ou clique em Ler de novo.</p>}
          {fichaAtual && !editando && (
            <>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-800">{fichaAtual.texto}</p>
              <p className="rounded-xl bg-white px-3 py-2 font-mono text-xs text-zinc-600 ring-1 ring-violet-100">{fichaAtual.frase_en}</p>
            </>
          )}
          {editando && (
            <div className="space-y-2">
              <textarea
                value={ficha.texto}
                onChange={(e) => setFicha({ ...ficha, texto: e.target.value })}
                rows={8}
                maxLength={4000}
                className="w-full rounded-xl border border-violet-200 bg-white px-3 py-2 text-sm outline-none focus:border-violet-500"
              />
              <label className="block space-y-1">
                <span className="text-xs text-zinc-500">Frase em inglês que vai nos prompts</span>
                <textarea
                  value={ficha.frase_en}
                  onChange={(e) => setFicha({ ...ficha, frase_en: e.target.value })}
                  rows={3}
                  maxLength={600}
                  className="w-full rounded-xl border border-violet-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-violet-500"
                />
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={pendente}
                  onClick={() =>
                    iniciar(async () => {
                      setAviso("");
                      if (aplicar(await salvarFicha(produtoId, ficha))) setEditando(false);
                    })
                  }
                  className="flex items-center gap-1 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-60"
                >
                  {pendente ? <LoaderCircle className="size-3.5 animate-spin" /> : <Check className="size-3.5" />} Salvar correção
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditando(false);
                    setFicha({ texto: fichaAtual?.texto ?? "", frase_en: fichaAtual?.frase_en ?? "" });
                  }}
                  className="rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-white"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
          {!fichaAtual && !lendo && <p className="text-xs text-violet-700">Ainda não li estas fotos. Clique em Ler as fotos (ou o Estúdio lê na hora de gerar).</p>}
        </div>
      )}

      <label className="block space-y-1.5">
        <span className="text-sm font-medium text-zinc-700">
          Descrição do anúncio <span className="font-normal text-zinc-400">(cole da Shopee: material, medidas, cores, o que vem)</span>
        </span>
        <textarea
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
          rows={4}
          maxLength={10_000}
          placeholder="Ex.: Sandália em couro sintético, salto bloco 5 cm, fivela dourada no tornozelo, palmilha acolchoada…"
          className="w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
        />
      </label>
      {descricao !== descricaoSalva && (
        <button
          type="button"
          disabled={pendente}
          onClick={() =>
            iniciar(async () => {
              const r = await salvarDescricao(produtoId, descricao);
              if (!r.ok) setAviso(r.erro ?? "Não consegui salvar.");
              else {
                setDescricaoSalva(descricao);
                router.refresh();
              }
            })
          }
          className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
        >
          {pendente ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />} Salvar descrição
        </button>
      )}
    </section>
  );
}
