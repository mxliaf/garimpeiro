import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LogOut, Package, Flame } from "lucide-react";
import { supabaseServidor } from "@/lib/supabase/server";
import { sair } from "./login/actions";

// Etapa 1: página inicial simples, só para confirmar login e banco. O visual completo vem na Etapa 4.
export default function Inicio() {
  return (
    <main className="mx-auto w-full max-w-3xl space-y-6 px-5 py-8">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Garimpeiro</h1>
        <form action={sair}>
          <button className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm text-zinc-600 hover:bg-zinc-200/60">
            <LogOut className="size-4" /> Sair
          </button>
        </form>
      </header>
      <Suspense fallback={<Resumo carregando />}>
        <ResumoDoBanco />
      </Suspense>
    </main>
  );
}

async function ResumoDoBanco() {
  const supabase = await supabaseServidor();
  const { data: sessao } = await supabase.auth.getClaims();
  if (!sessao?.claims) redirect("/login");

  const [{ count: produtos }, { count: virais }, { data: ultimos }] = await Promise.all([
    supabase.from("produtos").select("*", { count: "exact", head: true }),
    supabase.from("virais").select("*", { count: "exact", head: true }),
    supabase.from("produtos").select("id, titulo, imagem_url, fonte").order("criado_em", { ascending: false }).limit(12),
  ]);
  return (
    <>
      <Resumo email={String(sessao.claims.email ?? "")} produtos={produtos ?? 0} virais={virais ?? 0} />
      {ultimos && ultimos.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-zinc-700">Últimos produtos</h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {ultimos.map((p) => (
              <li key={p.id}>
                <Link href={`/produtos/${p.id}`} className="block overflow-hidden rounded-2xl bg-white ring-1 ring-zinc-200 hover:ring-emerald-600">
                  {p.imagem_url ? (
                    // eslint-disable-next-line @next/next/no-img-element -- fotos de vários sites
                    <img src={p.imagem_url} alt="" className="aspect-square w-full object-contain" referrerPolicy="no-referrer" />
                  ) : (
                    <div className="aspect-square w-full bg-zinc-100" />
                  )}
                  <p className="line-clamp-2 px-3 py-2 text-xs">{p.titulo}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function Resumo(props: { carregando?: boolean; email?: string; produtos?: number; virais?: number }) {
  const valor = (n?: number) => (props.carregando ? "…" : n);
  return (
    <>
      <p className="h-5 text-sm text-zinc-500">{props.email && `Logada como ${props.email}`}</p>
      <div className="grid grid-cols-2 gap-4">
        <div className="rounded-3xl bg-white p-5 ring-1 ring-zinc-200">
          <Package className="size-6 text-emerald-600" />
          <p className="mt-3 text-3xl font-semibold">{valor(props.produtos)}</p>
          <p className="text-sm text-zinc-500">produtos capturados</p>
        </div>
        <div className="rounded-3xl bg-white p-5 ring-1 ring-zinc-200">
          <Flame className="size-6 text-orange-500" />
          <p className="mt-3 text-3xl font-semibold">{valor(props.virais)}</p>
          <p className="text-sm text-zinc-500">produtos virais na gringa</p>
        </div>
      </div>
    </>
  );
}
