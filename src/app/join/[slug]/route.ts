import type { NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { SLUG_PATTERN } from "@/lib/validation/slug";

function redirectTo(path: string) {
  return new Response(null, {
    status: 303,
    headers: { Location: path, "Cache-Control": "private, no-store" },
  });
}

/**
 * Destino del QR fijo de alta. Crear una tarjeta con 0 sellos se puede repetir
 * sin efecto y no consume ningún token, por eso ocurre al abrir la URL.
 */
export async function GET(_request: NextRequest, context: RouteContext<"/join/[slug]">) {
  const { slug } = await context.params;
  if (!SLUG_PATTERN.test(slug)) return redirectTo("/app");

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) {
    return redirectTo(`/login?next=${encodeURIComponent(`/join/${slug}`)}`);
  }

  const { error } = await supabase.rpc("join_business", { p_slug: slug });
  if (error) throw new Error(`No se pudo crear la tarjeta (${error.code}).`);

  // Si el local no existe, la pantalla de la tarjeta muestra "no encontrado".
  return redirectTo(`/app/card/${slug}`);
}
