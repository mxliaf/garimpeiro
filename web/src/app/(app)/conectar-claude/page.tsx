import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ExternalLink, Plug } from "lucide-react";
import { Copiar } from "@/components/copiar";
import { chaveDoConector } from "@/lib/conector/chave";
import { URL_RESERVA } from "@/lib/reserva";
import { supabaseServidor } from "@/lib/supabase/server";

export default function ConectarClaude() {
  return (
    <main className="mx-auto w-full max-w-2xl space-y-5 px-4 py-5 sm:px-6 md:py-8">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-semibold">
          <Plug className="size-6 text-emerald-600" /> Conectar ao Claude
        </h1>
        <p className="text-sm text-zinc-500">
          Faça uma vez só. Depois, no Garimpeiro reserva, é só colar o link: o produto e as fotos vêm sozinhos.
        </p>
      </div>
      <Suspense fallback={<div className="h-72 animate-pulse rounded-3xl bg-zinc-200/60" />}>
        <Passos />
      </Suspense>
    </main>
  );
}

async function Passos() {
  const supabase = await supabaseServidor();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");
  const site = (await headers()).get("host");
  const endereco = `https://${site}/api/mcp/${chaveDoConector()}`;

  return (
    <ol className="list-decimal space-y-5 rounded-3xl bg-white p-5 pl-10 text-sm ring-1 ring-zinc-200 marker:font-semibold marker:text-emerald-700">
      <li className="space-y-2">
        <p>
          Abra os{" "}
          <a
            href="https://claude.ai/settings/connectors"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-emerald-700 underline"
          >
            conectores do Claude <ExternalLink className="size-3.5" />
          </a>{" "}
          e escolha adicionar um conector personalizado.
        </p>
      </li>
      <li className="space-y-2">
        <p>No nome, coloque exatamente:</p>
        <p className="flex items-center justify-between gap-3 rounded-xl bg-zinc-50 px-3 py-2">
          <code>Garimpeiro</code> <Copiar texto="Garimpeiro" />
        </p>
      </li>
      <li className="space-y-2">
        <p>No endereço (URL), cole:</p>
        <p className="flex items-center justify-between gap-3 rounded-xl bg-zinc-50 px-3 py-2">
          <code className="min-w-0 truncate">{endereco}</code> <Copiar texto={endereco} />
        </p>
        <p className="text-xs text-amber-700">
          Esse endereço é como uma senha: com ele dá para ver os seus produtos. Não mande para ninguém nem poste print.
        </p>
      </li>
      <li>
        <p>
          Salve, abra o{" "}
          <a href={URL_RESERVA} target="_blank" rel="noopener noreferrer" className="font-medium text-emerald-700 underline">
            Garimpeiro reserva
          </a>
          , cole um link e toque em Permitir quando o Claude pedir.
        </p>
      </li>
    </ol>
  );
}
