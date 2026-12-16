import { timingSafeEqual } from "node:crypto";
import { temApiShopee } from "@/lib/shopee/api";
import { executarGarimpo, guardar, lerGuardado } from "@/lib/shopee/executar";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * Garimpo diário, chamado pelo agendador da Vercel (vercel.json → crons).
 * A Vercel manda  Authorization: Bearer <CRON_SECRET>  quando a variável CRON_SECRET existe.
 * Só roda se a opção "Garimpar sozinho todo dia" estiver marcada na tela Garimpo.
 */
export const maxDuration = 300;

function autorizado(cabecalho: string | null) {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || segredo.length < 16 || !cabecalho?.startsWith("Bearer ")) return false;
  const a = Buffer.from(cabecalho.slice(7));
  const b = Buffer.from(segredo);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  if (!autorizado(request.headers.get("authorization"))) return Response.json({ ok: false }, { status: 401 });
  if (!temApiShopee()) return Response.json({ ok: false, erro: "sem credenciais da API da Shopee" }, { status: 500 });

  const banco = supabaseAdmin();
  const guardado = await lerGuardado(banco);
  if (!guardado.config.diario) return Response.json({ ok: true, rodou: false, motivo: "garimpo diário desligado" });

  const resumo = await executarGarimpo(banco, guardado.config, "diario");
  await guardar(banco, { ...guardado, ultima: resumo });
  return Response.json({ ok: true, rodou: true, novos: resumo.novos, atualizados: resumo.atualizados, erros: resumo.erros.length });
}
