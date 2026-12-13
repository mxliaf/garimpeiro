import { Suspense } from "react";
import Link from "next/link";
import { LogOut, Pickaxe } from "lucide-react";
import { MenuInferior, MenuInferiorAtivo, MenuLateral, MenuLateralAtivo } from "@/components/menu";
import { sair } from "../login/actions";

export default function LayoutApp({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-zinc-200 bg-white px-3 py-5 md:flex">
        <Link href="/" className="mb-6 flex items-center gap-2.5 px-2">
          <span className="grid size-9 place-items-center rounded-xl bg-emerald-600 text-white">
            <Pickaxe className="size-5" />
          </span>
          <span className="text-lg font-semibold">Garimpeiro</span>
        </Link>
        <Suspense fallback={<MenuLateral />}>
          <MenuLateralAtivo />
        </Suspense>
        <form action={sair} className="mt-auto">
          <button className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-zinc-500 hover:bg-zinc-100">
            <LogOut className="size-5" /> Sair
          </button>
        </form>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-zinc-200 bg-white/90 px-4 py-3 backdrop-blur md:hidden">
          <Link href="/" className="flex items-center gap-2">
            <span className="grid size-8 place-items-center rounded-lg bg-emerald-600 text-white">
              <Pickaxe className="size-4" />
            </span>
            <span className="font-semibold">Garimpeiro</span>
          </Link>
          <form action={sair}>
            <button aria-label="Sair" className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100">
              <LogOut className="size-5" />
            </button>
          </form>
        </header>

        <div className="flex-1 pb-20 md:pb-0">{children}</div>

        <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-zinc-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
          <Suspense fallback={<MenuInferior />}>
            <MenuInferiorAtivo />
          </Suspense>
        </footer>
      </div>
    </div>
  );
}
