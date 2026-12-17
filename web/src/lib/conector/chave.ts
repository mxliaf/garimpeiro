import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";

/**
 * Chave do endereço do conector do Claude. Vem do CAPTURE_SECRET_TOKEN (mão única: dela não se chega ao token),
 * então não precisa de variável nova. Para trocar a chave, troque o token.
 */
export function chaveDoConector(): string {
  const segredo = env("CAPTURE_SECRET_TOKEN");
  if (segredo.length < 32) throw new Error("CAPTURE_SECRET_TOKEN curto demais.");
  return createHmac("sha256", segredo).update("conector-claude-v1").digest("hex");
}

export function chaveValida(recebida: string): boolean {
  let certa: Buffer;
  try {
    certa = Buffer.from(chaveDoConector());
  } catch {
    return false;
  }
  const a = Buffer.from(recebida);
  return a.length === certa.length && timingSafeEqual(a, certa);
}
