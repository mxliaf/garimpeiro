import Link from "next/link";
import { ImageOff, Sparkles, Star } from "lucide-react";
import { Favorito } from "./favorito";
import { SeloConcorrencia } from "./conferir-afiliados";
import { compacto, real } from "@/lib/formato";

export type ProdutoResumo = {
  id: string;
  titulo: string;
  imagem_url: string | null;
  fonte: string;
  preco: number | null;
  comissao_pct: number | null;
  comissao_valor: number | null;
  vendas: number | null;
  afiliados: number | null;
  avaliacao: number | null;
  favorito: boolean;
};

export const SELOS: Record<string, { texto: string; cor: string }> = {
  shopee: { texto: "Shopee", cor: "bg-orange-500 text-white" },
  shopee_api: { texto: "Shopee", cor: "bg-orange-500 text-white" },
  tiktok: { texto: "TikTok", cor: "bg-zinc-900 text-white" },
  manual: { texto: "Manual", cor: "bg-zinc-200 text-zinc-700" },
};

export function CartaoProduto({ p }: { p: ProdutoResumo }) {
  const selo = SELOS[p.fonte] ?? SELOS.manual;
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-zinc-200 transition hover:shadow-md hover:ring-zinc-300">
      <Link href={`/produtos/${p.id}`} className="relative block aspect-square overflow-hidden bg-white">
        {p.imagem_url ? (
          // eslint-disable-next-line @next/next/no-img-element -- fotos de vários sites (Shopee, TikTok)
          <img src={p.imagem_url} alt="" loading="lazy" referrerPolicy="no-referrer" className="absolute inset-0 size-full object-contain p-2" />
        ) : (
          <div className="grid size-full place-items-center bg-zinc-50 text-zinc-300">
            <ImageOff className="size-8" />
          </div>
        )}
        <span className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-semibold ${selo.cor}`}>{selo.texto}</span>
        {p.preco != null && (
          <span className="absolute bottom-2 left-2 rounded-lg bg-emerald-600 px-2 py-0.5 text-xs font-bold text-white shadow-sm">
            {real.format(p.preco)}
          </span>
        )}
      </Link>
      <Favorito id={p.id} inicial={p.favorito} className="absolute right-2 top-2" />

      <div className="flex flex-1 flex-col gap-1.5 p-3">
        <Link href={`/produtos/${p.id}`} className="line-clamp-2 text-[13px] font-medium leading-snug hover:text-emerald-700">
          {p.titulo}
        </Link>
        {(p.comissao_pct != null || p.comissao_valor != null) && (
          <p className="text-xs font-semibold text-emerald-700">
            Comissão {p.comissao_pct != null ? `${String(p.comissao_pct).replace(".", ",")}%` : ""}
            {p.comissao_valor != null && <span className="font-normal text-emerald-600"> · {real.format(p.comissao_valor)}</span>}
          </p>
        )}
        <p className="flex items-center gap-2 text-[11px] text-zinc-500">
          {p.vendas != null && <span>{compacto.format(p.vendas)} vendidos</span>}
          {p.avaliacao != null && (
            <span className="inline-flex items-center gap-0.5">
              <Star className="size-3 fill-amber-400 text-amber-400" />
              {String(p.avaliacao).replace(".", ",")}
            </span>
          )}
        </p>
        {(p.afiliados != null || p.fonte === "shopee" || p.fonte === "shopee_api") && (
          <SeloConcorrencia afiliados={p.afiliados} vendas={p.vendas} />
        )}
        <Link
          href={`/produtos/${p.id}#estudio`}
          className="mt-auto flex items-center justify-center gap-1.5 rounded-xl bg-zinc-100 py-2 text-xs font-semibold text-zinc-700 transition hover:bg-emerald-600 hover:text-white"
        >
          <Sparkles className="size-3.5" /> Criar conteúdo
        </Link>
      </div>
    </article>
  );
}
