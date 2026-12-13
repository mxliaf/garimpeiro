import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Eye, Flame, PlayCircle, Search, ShoppingBag, Sparkles } from "lucide-react";
import { compacto } from "@/lib/formato";
import { LISTA_NICHOS } from "@/lib/nichos";
import { supabaseServidor } from "@/lib/supabase/server";
import { buscaShopee, termos, type Viral } from "@/lib/virais";

export default function Virais({ searchParams }: PageProps<"/virais">) {
  return (
    <main className="mx-auto w-full max-w-7xl space-y-5 px-4 py-5 sm:px-6 md:py-8">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-semibold">
          <Flame className="size-6 text-orange-500" /> Virais da gringa
        </h1>
        <p className="text-sm text-zinc-500">Produtos que estão bombando em vídeos lá fora. Ache na Shopee e crie o seu conteúdo.</p>
      </div>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-3xl bg-zinc-200/60" />}>
        {searchParams.then((sp) => {
          const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
          const nicho = LISTA_NICHOS.includes(um(sp.nicho)) ? um(sp.nicho) : "";
          return <Lista nicho={nicho} q={um(sp.q).trim().slice(0, 100)} />;
        })}
      </Suspense>
    </main>
  );
}

async function Lista({ nicho, q }: { nicho: string; q: string }) {
  const supabase = await supabaseServidor();
  const { data: sessao } = await supabase.auth.getClaims();
  if (!sessao?.claims) redirect("/login");

  let consulta = supabase.from("virais_ranking").select("*").order("views_total", { ascending: false }).limit(200);
  if (nicho) consulta = consulta.eq("nicho", nicho);
  if (q) {
    const termo = `%${q.replace(/[%_\\,()]/g, " ")}%`;
    consulta = consulta.or(`nome.ilike.${termo},nome_en.ilike.${termo},termos_busca.ilike.${termo}`);
  }
  const { data } = await consulta;
  const virais = (data ?? []) as Viral[];
  const link = (n: string) => {
    const p = new URLSearchParams();
    if (n) p.set("nicho", n);
    if (q) p.set("q", q);
    return p.size ? `/virais?${p}` : "/virais";
  };

  return (
    <>
      <div className="space-y-3 rounded-2xl bg-white p-3 ring-1 ring-zinc-200 sm:p-4">
        <form action="/virais" className="flex gap-2">
          {nicho && <input type="hidden" name="nicho" value={nicho} />}
          <label className="relative flex-1">
            <span className="sr-only">Buscar viral</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
            <input
              name="q"
              defaultValue={q}
              placeholder="Buscar viral"
              className="w-full rounded-xl border border-zinc-300 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
            />
          </label>
          <button className="rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700">Buscar</button>
        </form>
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {["", ...LISTA_NICHOS].map((n) => (
            <Link
              key={n || "todos"}
              href={link(n)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium ${
                nicho === n ? "bg-zinc-900 text-white" : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
              }`}
            >
              {n || "Todos os nichos"}
            </Link>
          ))}
        </div>
      </div>

      <p className="text-xs text-zinc-500">
        {virais.length} produto{virais.length === 1 ? "" : "s"} viral{virais.length === 1 ? "" : "is"}, do mais visto para o menos visto
      </p>

      {virais.length === 0 ? (
        <p className="rounded-3xl bg-white px-6 py-14 text-center text-sm text-zinc-600 ring-1 ring-zinc-200">Nenhum viral com esse filtro.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {virais.map((v, i) => (
            <li key={v.slug} className="flex">
              <article className="flex w-full flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-zinc-200 transition hover:shadow-md">
                <Link href={`/virais/${v.slug}`} className="relative block aspect-[4/5] overflow-hidden bg-zinc-900">
                  {v.capa && (
                    // eslint-disable-next-line @next/next/no-img-element -- capas do YouTube
                    <img src={v.capa} alt="" loading="lazy" className="absolute inset-0 size-full object-cover opacity-95" />
                  )}
                  <span className="absolute left-2 top-2 rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-bold text-zinc-800">#{i + 1}</span>
                  <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-lg bg-orange-500 px-2 py-0.5 text-xs font-bold text-white">
                    <Eye className="size-3.5" /> {compacto.format(v.views_total)}
                  </span>
                </Link>
                <div className="flex flex-1 flex-col gap-1.5 p-3">
                  <Link href={`/virais/${v.slug}`} className="line-clamp-2 text-[13px] font-medium leading-snug hover:text-emerald-700">
                    {v.nome}
                  </Link>
                  <p className="flex items-center gap-1 text-[11px] text-zinc-500">
                    <PlayCircle className="size-3.5" /> {v.videos} vídeo{v.videos === 1 ? "" : "s"} · {v.canais} canal{v.canais === 1 ? "" : "is"}
                  </p>
                  <div className="mt-auto grid gap-1.5 pt-1">
                    <a
                      href={buscaShopee(termos(v)[0])}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-1.5 rounded-xl bg-orange-500 py-2 text-xs font-semibold text-white hover:bg-orange-600"
                    >
                      <ShoppingBag className="size-3.5" /> Procurar na Shopee
                    </a>
                    <Link
                      href={`/virais/${v.slug}#estudio`}
                      className="flex items-center justify-center gap-1.5 rounded-xl bg-zinc-100 py-2 text-xs font-semibold text-zinc-700 hover:bg-emerald-600 hover:text-white"
                    >
                      <Sparkles className="size-3.5" /> Criar conteúdo
                    </Link>
                  </div>
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
