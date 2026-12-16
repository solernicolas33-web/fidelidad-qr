export const DEFAULT_NEXT_PATH = "/app";

const BASE = "http://internal.invalid";

/**
 * Destino después del login. El valor viene de la URL, así que solo se aceptan
 * rutas internas privadas (`/app`, `/join/…`, `/invite/…`): evita redirecciones
 * abiertas.
 */
export function safeNextPath(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/")) return DEFAULT_NEXT_PATH;

  const url = new URL(value, BASE);
  const isPrivate =
    url.pathname === "/app" ||
    url.pathname.startsWith("/app/") ||
    url.pathname.startsWith("/join/") ||
    url.pathname.startsWith("/invite/");
  if (url.origin !== BASE || !isPrivate) return DEFAULT_NEXT_PATH;

  return `${url.pathname}${url.search}`;
}
