import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Abas } from "./abas";
import { FormularioNovo } from "./formulario";
import { ImportarPlanilha } from "./importar-planilha";

export default function NovoProduto() {
  return (
    <main className="mx-auto w-full max-w-6xl space-y-5 px-4 py-5 sm:px-6 md:py-8">
      <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-zinc-600 hover:text-zinc-900">
        <ArrowLeft className="size-4" /> Produtos
      </Link>
      <div>
        <h1 className="text-2xl font-semibold">Adicionar produto</h1>
        <p className="text-sm text-zinc-500">Cole um print, preencha à mão ou traga vários de uma planilha.</p>
      </div>
      <Abas umPorUm={<FormularioNovo />} planilha={<ImportarPlanilha />} />
    </main>
  );
}
