import type { NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";

/** Solo formularios del propio sitio: otro origen no puede cerrar la sesión. */
function isSameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");

  return Boolean(origin && URL.canParse(origin) && new URL(origin).host === host);
}

// Solo POST: abrir o precargar una URL no debe cerrar la sesión.
export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return new Response("Origen no permitido", { status: 403 });
  }

  const supabase = await createClient();
  // `local`: cierra este dispositivo sin desconectar los demás. Las cookies se
  // borran aunque falle la red.
  await supabase.auth.signOut({ scope: "local" });

  return new Response(null, {
    status: 303,
    headers: { Location: "/login", "Cache-Control": "private, no-store" },
  });
}
