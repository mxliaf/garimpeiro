import { Suspense } from "react";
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

  const [{ count: produtos }, { count: virais }] = await Promise.all([
    supabase.from("produtos").select("*", { count: "exact", head: true }),
    supabase.from("virais").select("*", { count: "exact", head: true }),
  ]);
  return <Resumo email={String(sessao.claims.email ?? "")} produtos={produtos ?? 0} virais={virais ?? 0} />;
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
