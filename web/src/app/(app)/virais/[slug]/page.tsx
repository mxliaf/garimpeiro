import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Eye, Flame, PlayCircle, ShoppingBag } from "lucide-react";
import { Estudio } from "@/components/estudio";
import type { Conteudo } from "@/lib/estudio/acoes";
import { compacto } from "@/lib/formato";
import { produtoParaReserva } from "@/lib/reserva";
import { supabaseServidor } from "@/lib/supabase/server";
import { buscaShopee, buscaTikTok, termos, type Viral } from "@/lib/virais";

export const maxDuration = 300;

export default function PaginaViral({ params }: PageProps<"/virais/[slug]">) {
  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-5 sm:px-6 md:py-8">
      <Link href="/virais" className="inline-flex items-center gap-1.5 text-sm text-zinc-600 hover:text-zinc-900">
        <ArrowLeft className="size-4" /> Virais
      </Link>
      <Suspense fallback={<div className="h-80 animate-pulse rounded-3xl bg-zinc-200/60" />}>
        {params.then(({ slug }) => (
          <Detalhe slug={slug} />
        ))}
      </Suspense>
    </main>
  );
}

type Video = { video_id: string; url: string; titulo: string | null; canal: string | null; visualizacoes: number | null; miniatura: string | null };

async function Detalhe({ slug }: { slug: string }) {
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) notFound();
  const supabase = await supabaseServidor();
  const { data: sessao } = await supabase.auth.getClaims();
  if (!sessao?.claims) redirect("/login");

  const [{ data: v }, { data: videos }, { data: historico }] = await Promise.all([
    supabase.from("virais_ranking").select("*").eq("slug", slug).maybeSingle(),
    supabase
      .from("videos")
      .select("video_id, url, titulo, canal, visualizacoes, miniatura")
      .eq("produto_palpite", slug)
      .order("visualizacoes", { ascending: false, nullsFirst: false })
      .limit(24),
    supabase
      .from("conteudos")
      .select("id, tipo_video, modelo, criado_em, resultado")
      .eq("viral_slug", slug)
      .order("criado_em", { ascending: false })
      .limit(20),
  ]);
  if (!v) notFound();
  const viral = v as Viral;
  const lista = (videos ?? []) as Video[];

  return (
    <>
      <section className="grid gap-5 rounded-3xl bg-white p-4 ring-1 ring-zinc-200 sm:grid-cols-[200px_1fr] sm:p-5 lg:grid-cols-[260px_1fr]">
        <a href={viral.video_top ?? "#"} target="_blank" rel="noopener noreferrer" className="relative block aspect-[4/5] overflow-hidden rounded-2xl bg-zinc-900">
          {viral.capa && (
            // eslint-disable-next-line @next/next/no-img-element -- capa do YouTube
            <img src={viral.capa} alt={viral.nome} className="size-full object-cover" />
          )}
          <span className="absolute inset-0 grid place-items-center">
            <PlayCircle className="size-12 text-white/90 drop-shadow" />
          </span>
        </a>
        <div className="flex flex-col gap-3">
          <div>
            <h1 className="text-lg font-semibold leading-snug lg:text-2xl">{viral.nome}</h1>
            {viral.nome_en && <p className="text-sm text-zinc-500">{viral.nome_en}</p>}
          </div>
          <dl className="grid grid-cols-3 gap-2 text-sm">
            <div className="rounded-xl bg-orange-50 px-3 py-2">
              <dt className="text-xs text-orange-700">Views</dt>
              <dd className="flex items-center gap-1 font-semibold text-orange-700">
                <Flame className="size-4" /> {compacto.format(viral.views_total)}
              </dd>
            </div>
            <div className="rounded-xl bg-zinc-50 px-3 py-2">
              <dt className="text-xs text-zinc-500">Vídeos</dt>
              <dd className="font-semibold">{viral.videos}</dd>
            </div>
            <div className="rounded-xl bg-zinc-50 px-3 py-2">
              <dt className="text-xs text-zinc-500">Canais</dt>
              <dd className="font-semibold">{viral.canais}</dd>
            </div>
          </dl>
          {viral.descricao && <p className="text-sm text-zinc-600">{viral.descricao}</p>}
          <div className="space-y-2">
            <p className="text-xs font-medium text-zinc-500">Procurar na Shopee</p>
            <div className="flex flex-wrap gap-1.5">
              {termos(viral).map((t) => (
                <a
                  key={t}
                  href={buscaShopee(t)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-orange-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-600"
                >
                  <ShoppingBag className="size-3.5" /> {t}
                </a>
              ))}
              <a
                href={buscaTikTok(termos(viral)[0])}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-700"
              >
                No TikTok
              </a>
            </div>
            <p className="text-xs text-zinc-400">Achou o produto? Abra o anúncio e capture com a extensão para ter preço e comissão aqui.</p>
          </div>
        </div>
      </section>

      <Estudio
        alvo={{ viralSlug: viral.slug }}
        historico={(historico ?? []) as Conteudo[]}
        reserva={produtoParaReserva({
          titulo: viral.nome_en ? `${viral.nome} (${viral.nome_en})` : viral.nome,
          descricao: viral.descricao,
          nicho: viral.nicho,
        })}
      />

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 font-semibold">
          <PlayCircle className="size-5 text-emerald-600" /> Vídeos que viralizaram
        </h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {lista.map((video) => (
            <li key={video.video_id}>
              <a href={video.url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-2xl bg-white ring-1 ring-zinc-200 hover:ring-emerald-600">
                {video.miniatura && (
                  // eslint-disable-next-line @next/next/no-img-element -- miniatura do YouTube
                  <img src={video.miniatura} alt="" loading="lazy" className="aspect-video w-full object-cover" />
                )}
                <div className="space-y-0.5 p-2.5">
                  <p className="line-clamp-2 text-xs font-medium">{video.titulo}</p>
                  <p className="flex items-center gap-1 text-[11px] text-zinc-500">
                    <Eye className="size-3" /> {compacto.format(video.visualizacoes ?? 0)} · {video.canal}
                  </p>
                </div>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
