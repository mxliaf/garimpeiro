import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Renova a sessão do Supabase a cada navegação e manda para /login quem não está logada.
 * A checagem de verdade acontece de novo nas páginas e rotas (o proxy é só a primeira barreira).
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
          for (const [chave, valor] of Object.entries(headers ?? {})) response.headers.set(chave, valor);
        },
      },
    },
  );

  const { data } = await supabase.auth.getClaims();
  const logada = Boolean(data?.claims);
  const naLogin = request.nextUrl.pathname.startsWith("/login");

  if (!logada && !naLogin) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  if (logada && naLogin) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  // Tudo, menos arquivos estáticos, a rota da extensão, o conector do Claude e as tarefas agendadas (que usam chave própria).
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|api/capture|api/cron|api/mcp|\\.well-known|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)"],
};
