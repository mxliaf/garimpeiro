import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Clapperboard, ExternalLink, ImageOff, Link2, Star } from "lucide-react";
import { supabaseServidor } from "@/lib/supabase/server";
import { ApagarProduto } from "@/components/apagar-produto";
import { ConferirAfiliados } from "@/components/conferir-afiliados";
import { SELOS } from "@/components/cartao-produto";
import { Estudio } from "@/components/estudio";
import { Favorito } from "@/components/favorito";
import { FotosProduto } from "@/components/fotos-produto";
import { detalhesDoProduto, fichaDe, fotosDoProduto } from "@/lib/estudio/ficha";
import { sugestaoDe } from "@/lib/estudio/sugerir";
import type { Conteudo } from "@/lib/estudio/acoes";
import { compacto as inteiro, real } from "@/lib/formato";
import { produtoParaReserva } from "@/lib/reserva";

// O modo Caprichado do Gemini leva ~1 minuto; isto vale para as Server Actions da página.
export const maxDuration = 300;


export default function PaginaProduto({ params }: PageProps<"/produtos/[id]">) {
  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-5 sm:px-6 md:py-8">
      <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-zinc-600 hover:text-zinc-900">
        <ArrowLeft className="size-4" /> Produtos
      </Link>
      <Suspense fallback={<Esqueleto />}>{params.then(({ id }) => <Produto id={id} />)}</Suspense>
    </main>
  );
}

async function Produto({ id }: { id: string }) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await supabaseServidor();
  const { data: sessao } = await supabase.auth.getClaims();
  if (!sessao?.claims) redirect("/login");

  const [{ data: p }, { data: historico }] = await Promise.all([
    supabase.from("produtos").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("conteudos")
      .select("id, tipo_video, modelo, criado_em, resultado")
      .eq("produto_id", id)
      .order("criado_em", { ascending: false })
      .limit(20),
  ]);
  if (!p) notFound();

  const link = p.link_afiliado || p.link_produto;
  const selo = SELOS[p.fonte] ?? SELOS.manual;
  // vindos da planilha (dados_brutos é jsonb livre)
  const brutos = (p.dados_brutos ?? {}) as Record<string, unknown>;
  const texto = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
  const ideiaVideo = texto(brutos.ideia_video);
  const linkOferta = texto(brutos.link_oferta);
  const vendasDaApi = brutos.vendas_fonte === "api";
  const ofertaSegura = linkOferta && /^https:\/\/affiliate\.(shopee|tiktok)\./i.test(linkOferta) ? linkOferta : undefined;

  return (
    <>
      <section className="grid gap-5 rounded-3xl bg-white p-4 ring-1 ring-zinc-200 sm:grid-cols-[200px_1fr] sm:p-5 lg:grid-cols-[280px_1fr]">
        <div className="relative aspect-square overflow-hidden rounded-2xl bg-white ring-1 ring-zinc-100">
          {p.imagem_url ? (
            // eslint-disable-next-line @next/next/no-img-element -- fotos vêm de vários sites (Shopee, TikTok)
            <img src={p.imagem_url} alt={p.titulo} className="size-full object-contain" referrerPolicy="no-referrer" />
          ) : (
            <div className="grid size-full place-items-center content-center gap-2 p-4 text-center text-zinc-300">
              <ImageOff className="mx-auto size-10" />
              <p className="text-xs text-zinc-400">Sem foto. Envie as fotos do anúncio logo abaixo.</p>
            </div>
          )}
          <span className={`absolute left-2 top-2 rounded-full px-2.5 py-1 text-xs font-semibold ${selo.cor}`}>{selo.texto}</span>
          <Favorito id={p.id} inicial={p.favorito} className="absolute right-2 top-2" />
        </div>

        <div className="flex flex-col gap-3">
          <h1 className="text-lg font-semibold leading-snug lg:text-2xl">{p.titulo}</h1>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            {p.preco != null && <span className="text-2xl font-bold text-emerald-700">{real.format(p.preco)}</span>}
            {p.preco_original != null && p.preco_original > (p.preco ?? 0) && (
              <span className="text-sm text-zinc-400 line-through">{real.format(p.preco_original)}</span>
            )}
          </div>
          <dl className="grid grid-cols-2 gap-2 text-sm xl:grid-cols-4">
            <Dado rotulo="Comissão" valor={p.comissao_pct != null ? `${String(p.comissao_pct).replace(".", ",")}%` : null} extra={p.comissao_valor != null ? real.format(p.comissao_valor) : null} />
            <Dado rotulo={vendasDaApi ? "Vendidos (recentes, API)" : "Vendidos"} valor={p.vendas != null ? inteiro.format(p.vendas) : null} />
            <Dado
              rotulo="Avaliação"
              valor={
                p.avaliacao != null ? (
                  <span className="inline-flex items-center gap-1">
                    <Star className="size-3.5 fill-amber-400 text-amber-400" />
                    {String(p.avaliacao).replace(".", ",")}
                  </span>
                ) : null
              }
            />
            <Dado rotulo="Loja" valor={p.loja} />
          </dl>
          {(p.fonte === "shopee" || p.fonte === "shopee_api" || p.afiliados != null) && (
            <ConferirAfiliados id={p.id} afiliados={p.afiliados} vendas={p.vendas} />
          )}
          {p.descricao && <p className="line-clamp-4 text-sm text-zinc-600">{p.descricao}</p>}
          {ideiaVideo && (
            <p className="flex gap-2 rounded-xl bg-violet-50 px-3 py-2 text-sm text-violet-900">
              <Clapperboard className="mt-0.5 size-4 shrink-0" />
              <span>
                <b className="font-semibold">Ideia de vídeo:</b> {ideiaVideo}
              </span>
            </p>
          )}
          <div className="mt-auto flex flex-wrap items-center gap-2">
          {link && (
            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-fit items-center gap-1.5 rounded-xl bg-zinc-100 px-3.5 py-2 text-sm font-medium hover:bg-zinc-200"
            >
              Ver na loja <ExternalLink className="size-4" />
            </a>
          )}
          {!p.link_afiliado && ofertaSegura && (
            <a
              href={ofertaSegura}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-fit items-center gap-1.5 rounded-xl bg-orange-50 px-3.5 py-2 text-sm font-medium text-orange-800 hover:bg-orange-100"
            >
              Pegar link de afiliado <Link2 className="size-4" />
            </a>
          )}
          {p.nicho && <span className="rounded-full bg-zinc-100 px-3 py-1.5 text-xs text-zinc-600">{p.nicho}</span>}
          <span className="ml-auto">
            <ApagarProduto id={p.id} />
          </span>
          </div>
        </div>
      </section>

      <FotosProduto
        key={p.id}
        produtoId={p.id}
        descricao={p.descricao}
        inicial={{ fotos: fotosDoProduto(p.imagem_url, p.dados_brutos), capa: p.imagem_url, ficha: fichaDe(p.dados_brutos) }}
      />

      <Estudio
        alvo={{ produtoId: p.id }}
        historico={(historico ?? []) as Conteudo[]}
        reserva={{ id: p.id, ...produtoParaReserva({ ...p, detalhes: detalhesDoProduto(p.dados_brutos) }, fichaDe(p.dados_brutos)) }}
        ideia={ideiaVideo}
        sugestao={sugestaoDe(p.dados_brutos)}
      />
    </>
  );
}

function Dado({ rotulo, valor, extra }: { rotulo: string; valor: React.ReactNode; extra?: string | null }) {
  return (
    <div className="rounded-xl bg-zinc-50 px-3 py-2">
      <dt className="text-xs text-zinc-500">{rotulo}</dt>
      <dd className="truncate font-medium">
        {valor ?? <span className="text-zinc-300">—</span>}
        {extra && <span className="ml-1 text-xs font-normal text-zinc-500">({extra})</span>}
      </dd>
    </div>
  );
}

function Esqueleto() {
  return (
    <div className="space-y-6">
      <div className="h-72 animate-pulse rounded-3xl bg-zinc-200/60" />
      <div className="h-64 animate-pulse rounded-3xl bg-zinc-200/60" />
    </div>
  );
}
