import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Heart, PackageSearch, Plus, Search } from "lucide-react";
import { CartaoProduto, type ProdutoResumo } from "@/components/cartao-produto";
import { concorrencia } from "@/lib/concorrencia";
import { LISTA_NICHOS } from "@/lib/nichos";
import { supabaseServidor } from "@/lib/supabase/server";

type Filtros = { q: string; fonte: string; nicho: string; fav: boolean; ordem: string; conc: string };

const FONTES = [
  ["", "Todos"],
  ["shopee", "Shopee"],
  ["tiktok", "TikTok Shop"],
  ["manual", "Manuais"],
] as const;

const ORDENS = [
  ["", "Mais recentes"],
  ["vendas", "Mais vendidos"],
  ["comissao", "Maior comissão"],
  ["afiliados", "Menos afiliados"],
] as const;

// Concorrência (afiliados × vendas). Produto com mais afiliados que vendas nunca aparece, a não ser em "Descartados".
const CONCORRENCIAS = [
  ["", "Todos"],
  ["boas", "Boas oportunidades"],
  ["conferir", "Conferir afiliados"],
  ["descartados", "Descartados"],
] as const;

function lerFiltros(sp: Record<string, string | string[] | undefined>): Filtros {
  const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  return {
    q: um(sp.q).trim().slice(0, 100),
    fonte: FONTES.some(([v]) => v === um(sp.fonte)) ? um(sp.fonte) : "",
    nicho: LISTA_NICHOS.includes(um(sp.nicho)) ? um(sp.nicho) : "",
    fav: um(sp.fav) === "1",
    ordem: ORDENS.some(([v]) => v === um(sp.ordem)) ? um(sp.ordem) : "",
    conc: CONCORRENCIAS.some(([v]) => v === um(sp.conc)) ? um(sp.conc) : "",
  };
}

/** Endereço com um filtro trocado, mantendo os outros. */
function com(f: Filtros, troca: Partial<Filtros>) {
  const n = { ...f, ...troca };
  const p = new URLSearchParams();
  if (n.q) p.set("q", n.q);
  if (n.fonte) p.set("fonte", n.fonte);
  if (n.nicho) p.set("nicho", n.nicho);
  if (n.fav) p.set("fav", "1");
  if (n.ordem) p.set("ordem", n.ordem);
  if (n.conc) p.set("conc", n.conc);
  const s = p.toString();
  return s ? `/?${s}` : "/";
}

export default function Produtos({ searchParams }: PageProps<"/">) {
  return (
    <main className="mx-auto w-full max-w-7xl space-y-5 px-4 py-5 sm:px-6 md:py-8">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Produtos</h1>
          <p className="text-sm text-zinc-500">O que você capturou na Shopee e no TikTok Shop</p>
        </div>
        <Link
          href="/produtos/novo"
          className="hidden items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 sm:flex"
        >
          <Plus className="size-4" /> Adicionar
        </Link>
      </div>
      <Suspense fallback={<Esqueleto />}>{searchParams.then((sp) => <Caixa filtros={lerFiltros(sp)} />)}</Suspense>
    </main>
  );
}

async function Caixa({ filtros: f }: { filtros: Filtros }) {
  const supabase = await supabaseServidor();
  const { data: sessao } = await supabase.auth.getClaims();
  if (!sessao?.claims) redirect("/login");

  let consulta = supabase
    .from("produtos")
    .select("id, titulo, imagem_url, fonte, preco, comissao_pct, comissao_valor, vendas, afiliados, avaliacao, favorito", { count: "exact" });
  if (f.q) consulta = consulta.ilike("titulo", `%${f.q.replace(/[%_\\]/g, "\\$&")}%`);
  if (f.fonte === "shopee") consulta = consulta.in("fonte", ["shopee", "shopee_api"]);
  else if (f.fonte) consulta = consulta.eq("fonte", f.fonte);
  if (f.nicho) consulta = consulta.eq("nicho", f.nicho);
  if (f.fav) consulta = consulta.eq("favorito", true);
  if (f.ordem === "vendas") consulta = consulta.order("vendas", { ascending: false, nullsFirst: false });
  else if (f.ordem === "comissao") consulta = consulta.order("comissao_pct", { ascending: false, nullsFirst: false });
  else if (f.ordem === "afiliados") consulta = consulta.order("afiliados", { ascending: true, nullsFirst: false });
  consulta = consulta.order("criado_em", { ascending: false }).limit(f.conc ? 1000 : 200);

  const { data, count: total } = await consulta;
  // a comparação afiliados × vendas é entre duas colunas: é feita aqui, não no banco
  const nivel = (p: ProdutoResumo) => concorrencia(p.afiliados, p.vendas).nivel;
  const todos = (data ?? []) as ProdutoResumo[];
  const descartados = todos.filter((p) => nivel(p) === "descartar").length;
  const produtos = todos
    .filter((p) => {
      const n = nivel(p);
      if (f.conc === "descartados") return n === "descartar";
      if (n === "descartar") return false;
      if (f.conc === "boas") return n === "pouca" || n === "boa";
      if (f.conc === "conferir") return n === "conferir" && (p.fonte === "shopee" || p.fonte === "shopee_api");
      return true;
    })
    .slice(0, 200);
  const count = f.conc ? produtos.length : (total ?? todos.length) - descartados;
  const filtrando = Boolean(f.q || f.fonte || f.nicho || f.fav || f.conc);

  return (
    <>
      <div className="space-y-3 rounded-2xl bg-white p-3 ring-1 ring-zinc-200 sm:p-4">
        <form action="/" className="flex gap-2">
          {f.fonte && <input type="hidden" name="fonte" value={f.fonte} />}
          {f.nicho && <input type="hidden" name="nicho" value={f.nicho} />}
          {f.fav && <input type="hidden" name="fav" value="1" />}
          {f.ordem && <input type="hidden" name="ordem" value={f.ordem} />}
          {f.conc && <input type="hidden" name="conc" value={f.conc} />}
          <label className="relative flex-1">
            <span className="sr-only">Buscar produto</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
            <input
              name="q"
              defaultValue={f.q}
              placeholder="Buscar produto"
              className="w-full rounded-xl border border-zinc-300 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
            />
          </label>
          <button className="rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700">Buscar</button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-zinc-100 p-1">
            {FONTES.map(([v, rotulo]) => (
              <Link
                key={v}
                href={com(f, { fonte: v })}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${f.fonte === v ? "bg-white shadow-sm" : "text-zinc-600"}`}
              >
                {rotulo}
              </Link>
            ))}
          </div>
          <Link
            href={com(f, { fav: !f.fav })}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium ring-1 ${
              f.fav ? "bg-rose-50 text-rose-700 ring-rose-200" : "text-zinc-600 ring-zinc-200 hover:bg-zinc-50"
            }`}
          >
            <Heart className={`size-3.5 ${f.fav ? "fill-rose-500 text-rose-500" : ""}`} /> Favoritos
          </Link>
          <div className="ml-auto flex gap-1 text-xs">
            {ORDENS.map(([v, rotulo]) => (
              <Link
                key={v}
                href={com(f, { ordem: v })}
                className={`rounded-lg px-2.5 py-1.5 ${f.ordem === v ? "font-semibold text-emerald-700" : "text-zinc-500 hover:text-zinc-800"}`}
              >
                {rotulo}
              </Link>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {CONCORRENCIAS.map(([v, rotulo]) => (
            <Link
              key={v || "todas"}
              href={com(f, { conc: v })}
              className={`rounded-full px-3 py-1.5 text-xs font-medium ring-1 ${
                f.conc === v ? "bg-emerald-600 text-white ring-emerald-600" : "text-zinc-600 ring-zinc-200 hover:bg-zinc-50"
              }`}
            >
              {rotulo}
              {v === "descartados" && descartados > 0 && f.conc !== "descartados" ? ` (${descartados})` : ""}
            </Link>
          ))}
        </div>

        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {["", ...LISTA_NICHOS].map((n) => (
            <Link
              key={n || "todos"}
              href={com(f, { nicho: n })}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium ${
                f.nicho === n ? "bg-zinc-900 text-white" : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
              }`}
            >
              {n || "Todos os nichos"}
            </Link>
          ))}
        </div>
      </div>

      <p className="text-xs text-zinc-500">
        {count ?? produtos.length} produto{(count ?? produtos.length) === 1 ? "" : "s"}
        {filtrando && (
          <>
            {" · "}
            <Link href="/" className="font-medium text-emerald-700 hover:underline">
              limpar filtros
            </Link>
          </>
        )}
      </p>

      {produtos.length === 0 ? (
        <Vazio filtrando={filtrando} />
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {produtos.map((p) => (
            <li key={p.id} className="flex">
              <CartaoProduto p={p} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Vazio({ filtrando }: { filtrando: boolean }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-3xl bg-white px-6 py-14 text-center ring-1 ring-zinc-200">
      <PackageSearch className="size-10 text-emerald-600" />
      {filtrando ? (
        <p className="text-sm text-zinc-600">Nenhum produto com esses filtros.</p>
      ) : (
        <>
          <p className="font-semibold">O próximo produto começa aqui</p>
          <p className="max-w-sm text-sm text-zinc-500">
            Abra um produto na Shopee ou no TikTok Shop e clique na extensão do Garimpeiro, ou adicione à mão (dá para colar um print).
          </p>
          <Link href="/produtos/novo" className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700">
            Adicionar produto
          </Link>
        </>
      )}
    </div>
  );
}

function Esqueleto() {
  return (
    <div className="space-y-4">
      <div className="h-36 animate-pulse rounded-2xl bg-zinc-200/60" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {Array.from({ length: 10 }, (_, i) => (
          <div key={i} className="aspect-[3/4] animate-pulse rounded-2xl bg-zinc-200/60" />
        ))}
      </div>
    </div>
  );
}
