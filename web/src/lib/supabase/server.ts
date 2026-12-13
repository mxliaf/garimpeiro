import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";

/** Cliente do Supabase para Server Components, Server Actions e Route Handlers (age como a usuária logada). */
export async function supabaseServidor() {
  const cookieStore = await cookies();
  // O Supabase lê o relógio (validade do login). io() faz essa parte rodar só na hora do pedido,
  // nunca na pré-renderização do Next.js (senão dá o erro "unstable value Date.now()").
  await io();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Em Server Components não dá para gravar cookies; o proxy.ts renova a sessão.
          }
        },
      },
    },
  );
}
