"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Flame, Package, Pickaxe, PlusCircle } from "lucide-react";

export const ITENS_MENU = [
  { href: "/", rotulo: "Produtos", icone: Package },
  { href: "/garimpo", rotulo: "Garimpo", icone: Pickaxe },
  { href: "/virais", rotulo: "Virais", icone: Flame },
  { href: "/produtos/novo", rotulo: "Adicionar", icone: PlusCircle },
] as const;

function ativo(caminho: string | null, href: string) {
  if (!caminho) return false;
  if (href === "/") return caminho === "/" || (caminho.startsWith("/produtos/") && caminho !== "/produtos/novo");
  return caminho === href || (href === "/virais" && caminho.startsWith("/virais/"));
}

/** Menu lateral (tablet e computador). */
export function MenuLateral({ caminho = null }: { caminho?: string | null }) {
  return (
    <nav className="flex flex-col gap-1">
      {ITENS_MENU.map(({ href, rotulo, icone: Icone }) => (
        <Link
          key={href}
          href={href}
          className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
            ativo(caminho, href) ? "bg-emerald-50 text-emerald-700" : "text-zinc-600 hover:bg-zinc-100"
          }`}
        >
          <Icone className="size-5" />
          {rotulo}
        </Link>
      ))}
    </nav>
  );
}

/** Barra de baixo (celular). */
export function MenuInferior({ caminho = null }: { caminho?: string | null }) {
  return (
    <nav className="grid grid-cols-4">
      {ITENS_MENU.map(({ href, rotulo, icone: Icone }) => (
        <Link
          key={href}
          href={href}
          className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${
            ativo(caminho, href) ? "text-emerald-700" : "text-zinc-500"
          }`}
        >
          <Icone className="size-6" />
          {rotulo}
        </Link>
      ))}
    </nav>
  );
}

// As versões "Ativo" leem o endereço e marcam a página atual; ficam dentro de <Suspense>,
// com o menu sem marcação como reserva (exigência do Next.js 16 para hooks de URL).
export function MenuLateralAtivo() {
  return <MenuLateral caminho={usePathname()} />;
}

export function MenuInferiorAtivo() {
  return <MenuInferior caminho={usePathname()} />;
}
