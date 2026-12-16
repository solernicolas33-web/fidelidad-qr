import "server-only";

import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";

import { getSupabaseEnv } from "./env";

/**
 * Cliente para Server Components, Server Actions y Route Handlers.
 * Actúa con la sesión del usuario, bajo RLS. Crear uno nuevo en cada request.
 *
 * Para verificar identidad usar `getClaims()` o `getUser()`, nunca `getSession()`.
 */
export async function createClient() {
  const cookieStore = await cookies();
  // supabase-js mira la hora al leer la sesión: que no ocurra al prerenderizar.
  await io();
  const { url, publishableKey } = getSupabaseEnv();

  return createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Los Server Components no pueden escribir cookies. La renovación de
          // la sesión la hace `src/proxy.ts`.
        }
      },
    },
  });
}
