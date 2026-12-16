import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { getSupabaseEnv } from "@/lib/supabase/env";

/**
 * Renueva la sesión de Supabase en cada petición y hace las redirecciones de
 * entrada. No es la barrera de seguridad: cada página vuelve a verificar la
 * identidad y la base aplica RLS.
 */
export async function proxy(request: NextRequest) {
  const { url, publishableKey } = getSupabaseEnv();
  let response = NextResponse.next({ request });
  let cacheHeaders: Record<string, string> = {};

  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        // En el request, para que los Server Components lean la sesión nueva.
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        // En la respuesta, para que el navegador la guarde.
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        cacheHeaders = { ...cacheHeaders, ...headers };
        Object.entries(cacheHeaders).forEach(([key, value]) =>
          response.headers.set(key, value),
        );
      },
    },
  });

  // No poner código entre la creación del cliente y esta llamada.
  const { data } = await supabase.auth.getClaims();
  const isAuthenticated = Boolean(data?.claims);
  const { pathname, search } = request.nextUrl;

  const redirectTo = (path: string, next?: string) => {
    const target = new URL(path, request.url);
    if (next) target.searchParams.set("next", next);

    const redirect = NextResponse.redirect(target);
    // Sin esto se perdería la sesión recién renovada (o su borrado).
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    Object.entries(cacheHeaders).forEach(([key, value]) =>
      redirect.headers.set(key, value),
    );
    return redirect;
  };

  if (pathname === "/") {
    return redirectTo(isAuthenticated ? "/app" : "/login");
  }

  const isPrivate =
    pathname === "/app" ||
    pathname.startsWith("/app/") ||
    pathname.startsWith("/join/") ||
    pathname.startsWith("/invite/");
  if (isPrivate && !isAuthenticated) {
    return redirectTo("/login", `${pathname}${search}`);
  }

  return response;
}

export const config = {
  matcher: [
    "/app/:path*",
    "/join/:path*",
    "/invite/:path*",
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
