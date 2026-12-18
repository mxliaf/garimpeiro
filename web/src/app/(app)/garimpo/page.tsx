import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ExternalLink, ImageOff, TriangleAlert } from "lucide-react";
import { ConferirAfiliados } from "@/components/conferir-afiliados";
import { concorrencia } from "@/lib/concorrencia";
import { compacto, dataHora, real } from "@/lib/formato";
import { temApiShopee } from "@/lib/shopee/api";
import { lerGuardado } from "@/lib/shopee/executar";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServidor } from "@/lib/supabase/server";
import { PainelGarimpo } from "./painel";

// a busca na API da Shopee leva de 20 s a 1 min (vale para a Server Action do botão)
export const maxDuration = 300;

export default function Garimpo() {
  return (
    <main className="mx-auto w-full max-w-6xl space-y-5 px-4 py-5 sm:px-6 md:py-8">
      <div>
        <h1 className="text-2xl font-semibold">Garimpo automático</h1>
        <p className="text-sm text-zinc-500">
          Busca produtos na API de Afiliados da Shopee e grava os melhores na sua lista, já com o seu link de afiliada.
        </p>
      </div>
      <Suspense fallback={<div className="h-80 animate-pulse rounded-3xl bg-zinc-200/60" />}>
        <Conteudo />
      </Suspense>
    </main>
  );
}

type Linha = {
  id: string;
  titulo: string;
  imagem_url: string | null;
  fonte: string;
  preco: number | null;
  comissao_pct: number | null;
  comissao_valor: number | null;
  vendas: number | null;
  afiliados: number | null;
  link_produto: string | null;
  dados_brutos: Record<string, unknown> | null;
};

async function Conteudo() {
  const supabase = await supabaseServidor();
  const { data: sessao } = await supabase.auth.getClaims();
  if (!sessao?.claims) redirect("/login");

  const [guardado, { data }] = await Promise.all([
    lerGuardado(supabaseAdmin()),
    supabase
      .from("produtos")
      .select("id, titulo, imagem_url, fonte, preco, comissao_pct, comissao_valor, vendas, afiliados, link_produto, dados_brutos")
      .in("fonte", ["shopee", "shopee_api"])
      .order("atualizado_em", { ascending: false })
      .limit(1000),
  ]);
  const linhas = (data ?? []) as Linha[];
  const potencialDe = (l: Linha) => Number(l.dados_brutos?.potencial ?? 0) || (l.comissao_valor ?? 0) * (l.vendas ?? 0);

  // campeões de venda de rodadas antigas: quase sempre já têm afiliados demais, não vale conferir
  const teto = guardado.config.vendasMax;
  const campeao = (l: Linha) => teto > 0 && Number(l.dados_brutos?.vendas_api ?? 0) > teto;
  const esperando = linhas.filter((l) => l.afiliados == null);
  const campeoes = esperando.filter(campeao).length;
  const conferir = esperando
    .filter((l) => !campeao(l))
    .sort((a, b) => potencialDe(b) - potencialDe(a))
    .slice(0, 40);
  const aprovados = linhas
    .map((l) => ({ l, c: concorrencia(l.afiliados, l.vendas) }))
    .filter(({ c }) => c.nivel === "pouca" || c.nivel === "boa")
    .sort((a, b) => (b.c.porAfiliado ?? Infinity) - (a.c.porAfiliado ?? Infinity) || potencialDe(b.l) - potencialDe(a.l))
    .slice(0, 40)
    .map(({ l }) => l);
  const descartados = linhas.filter((l) => concorrencia(l.afiliados, l.vendas).nivel === "descartar").length;
  const temApi = temApiShopee();
  const ultima = guardado.ultima;

  return (
    <>
      {!temApi && (
        <p className="flex gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          Falta cadastrar SHOPEE_AFFILIATE_APP_ID e SHOPEE_AFFILIATE_SECRET nas variáveis do site (na Vercel: Settings → Environment Variables).
        </p>
      )}

      <PainelGarimpo config={guardado.config} temApi={temApi} />

      {ultima && (
        <p className="text-xs text-zinc-500">
          Última rodada: {dataHora.format(new Date(ultima.quando))} ({ultima.origem === "diario" ? "automática" : "pelo botão"}) · {ultima.novos} novos,{" "}
          {ultima.atualizados} atualizados
        </p>
      )}

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Conferir afiliados no app ({conferir.length})</h2>
          <p className="text-sm text-zinc-500">
            Os melhores do garimpo primeiro. Toque em &ldquo;Abrir na Shopee&rdquo;, tire print da parte com &ldquo;Afiliados promoveram&rdquo; e mande aqui.
            Produto com mais afiliados que vendas sai da lista sozinho.
            {campeoes > 0 && ` Escondi ${campeoes} campeões de venda (mais de ${teto.toLocaleString("pt-BR")} vendas recentes), que já têm afiliados demais.`}
          </p>
        </div>
        {conferir.length === 0 ? (
          <Vazio texto="Nenhum produto esperando. Rode o garimpo para trazer mais." />
        ) : (
          <ul className="space-y-2">
            {conferir.map((l) => (
              <LinhaProduto key={l.id} l={l} />
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Boas oportunidades ({aprovados.length})</h2>
          <p className="text-sm text-zinc-500">
            Menos de 200 afiliados, ou pelo menos 10 vendas por afiliado, e sempre menos afiliados que vendas.
            {descartados > 0 && (
              <>
                {" "}
                <Link href="/?conc=descartados" className="font-medium text-emerald-700 hover:underline">
                  {descartados} descartado{descartados === 1 ? "" : "s"}
                </Link>
              </>
            )}
          </p>
        </div>
        {aprovados.length === 0 ? (
          <Vazio texto="Assim que você conferir os afiliados, os produtos bons aparecem aqui." />
        ) : (
          <ul className="space-y-2">
            {aprovados.map((l) => (
              <LinhaProduto key={l.id} l={l} />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function LinhaProduto({ l }: { l: Linha }) {
  const vendasApi = l.dados_brutos?.vendas_fonte === "api";
  const link = l.link_produto && /^https:\/\/(s\.)?shopee\.com\.br\//.test(l.link_produto) ? l.link_produto : null;
  return (
    <li className="flex gap-3 rounded-2xl bg-white p-3 ring-1 ring-zinc-200">
      <Link href={`/produtos/${l.id}`} className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-zinc-50 sm:size-24">
        {l.imagem_url ? (
          // eslint-disable-next-line @next/next/no-img-element -- fotos da Shopee
          <img src={l.imagem_url} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-contain" />
        ) : (
          <ImageOff className="m-auto size-6 h-full text-zinc-300" />
        )}
      </Link>
      <div className="min-w-0 flex-1 space-y-1.5">
        <Link href={`/produtos/${l.id}`} className="line-clamp-2 text-sm font-medium leading-snug hover:text-emerald-700">
          {l.titulo}
        </Link>
        <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-zinc-600">
          {l.preco != null && <span className="font-semibold text-zinc-900">{real.format(l.preco)}</span>}
          {l.comissao_valor != null && (
            <span className="font-semibold text-emerald-700">
              ganha {real.format(l.comissao_valor)}
              {l.comissao_pct != null && <span className="font-normal"> ({String(l.comissao_pct).replace(".", ",")}%)</span>}
            </span>
          )}
          {l.vendas != null && (
            <span>
              {compacto.format(l.vendas)} vendidos{vendasApi ? " (recentes)" : ""}
            </span>
          )}
        </p>
        <div className="flex flex-wrap items-start gap-2">
          <ConferirAfiliados id={l.id} afiliados={l.afiliados} vendas={l.vendas} compacto />
          {link && (
            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium text-orange-700 ring-1 ring-orange-200 hover:bg-orange-50"
            >
              Abrir na Shopee <ExternalLink className="size-3.5" />
            </a>
          )}
        </div>
      </div>
    </li>
  );
}

function Vazio({ texto }: { texto: string }) {
  return <p className="rounded-2xl bg-white px-4 py-6 text-center text-sm text-zinc-500 ring-1 ring-zinc-200">{texto}</p>;
}
