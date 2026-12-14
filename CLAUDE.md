# Fidelidad QR

SaaS multi-local (multi-tenant) de tarjetas de fidelización con QR dinámico de un solo uso para locales gastronómicos.

## Regla crítica
**Jamás leas, muestres ni modifiques `.env.local`** (ni ningún `.env*.local`). Ahí están las claves reales.

- Tampoco por vías indirectas: scripts, búsquedas que lo incluyan, volcado de variables de entorno o logs que impriman claves.
- Los nombres de las variables están en `.env.example`. Si hace falta una nueva, agregala ahí y pedile al usuario que la cargue.

## Stack
- Next.js (App Router), TypeScript en modo estricto, Tailwind CSS.
- Supabase: PostgreSQL con RLS, Auth con Google, Storage para logos y banners.
- Despliegue en Vercel.

Las versiones se fijan al inicializar la app. Antes de usar una API de Next.js o Supabase, confirmá que corresponde a la versión instalada (por ejemplo, en Next.js 16 `middleware.ts` pasó a ser `proxy.ts`).

## Roles
El rol es **por local**: una persona puede ser cliente en uno y empleada en otro.

| Rol | Puede |
|---|---|
| `cliente` | Ver su tarjeta de cada local con la marca del local, escanear QR de sellos, mostrar su QR de canje. |
| `empleado` | Generar el QR de sello y validar canjes, solo en su local. |
| `dueño` | Configurar nombre, logo, banner, color, cantidad de sellos y premio; gestionar empleados; ver métricas; enviar ofertas. También puede hacer lo del empleado. |

`empleado` y `dueño` salen de `memberships` (valores `empleado` y `dueno`). `cliente` es quien tiene una tarjeta.

## Flujos
1. **Alta del cliente:** login con Google; la tarjeta se crea para el par (usuario, local).
2. **Sumar sello:** el empleado genera un QR, el cliente lo escanea desde la app y la base registra el sello. La pantalla del empleado avisa que se usó.
3. **Canjear premio:** el cliente con la tarjeta completa muestra su QR de canje, el empleado lo valida y los sellos se descuentan en la misma transacción.
4. **Configurar local:** el dueño edita marca y programa; las pantallas del cliente lo reflejan.

Todo QR vence a los **60 segundos** y se usa **una sola vez**.

## Modelo de dominio
| Tabla | Contenido |
|---|---|
| `businesses` | Local: nombre, slug, logo, banner, color, sellos requeridos, premio |
| `memberships` | (usuario, local, rol) de empleados y dueños |
| `cards` | Tarjeta de un cliente en un local |
| `qr_tokens` | Hash del token, propósito, local, emisor, vencimiento, uso |
| `ledger` | Historial *append-only* de sellos, canjes y anulaciones |
| `offers` | Ofertas que envía el dueño |

El saldo de una tarjeta se deriva de `ledger`. Si se guarda en caché, solo lo actualiza la misma función que escribe el asiento.

## Invariantes de seguridad
1. RLS activado en toda tabla expuesta, en la misma migración que la crea.
2. Ningún dato de un local es visible o editable desde otro.
3. El navegador nunca escribe directo en `ledger` ni en `qr_tokens`.
4. La autorización se decide en la base. La UI y el proxy no son barreras suficientes.
5. El rol nunca sale de `user_metadata` ni de un dato enviado por el navegador.
6. La clave secreta solo se usa en el servidor.
7. El vencimiento y el uso único de un token los decide la base de datos.

## Convenciones
- Textos de la interfaz en español; identificadores de código y de base en inglés.
- Server Components por defecto; `"use client"` solo si hace falta.
- Toda entrada se valida en el servidor.
- Cambios de base solo por migraciones en `supabase/migrations/`; no se edita una migración ya aplicada.
- Estructura prevista:
  ```
  src/app/         rutas (cliente, empleado, dueño)
  src/components/  UI
  src/lib/         clientes de Supabase, validaciones, tema
  supabase/        migraciones y pruebas
  ```

## Skills
| Skill | Usar al tocar |
|---|---|
| `supabase-multitenant-rls` | Tablas, migraciones, políticas, funciones SQL, Storage, acceso a datos |
| `dynamic-qr-tokens` | Emisión, visualización, escaneo o validación de QR |
| `tenant-branding-ui` | Pantallas, componentes, marca del local |
| `security-verification` | Antes de dar por terminado un cambio de base, permisos o tokens |

## Terminado significa
- Compila, sin errores de tipos ni de lint.
- Si toca base, permisos o tokens: pruebas de `security-verification` ejecutadas y en verde.
- Si toca UI: revisada a 360 px de ancho.
- Lo que no se pudo ejecutar se informa como no verificado.

Los comandos del proyecto se agregan acá cuando exista la app.

## Decisiones abiertas
Preguntá antes de implementar cualquiera de estas:
- **Cliente nuevo:** el login puede tardar más que el QR. Propuesta: un QR fijo de alta que no dé sellos.
- **Tarjeta completa:** propuesta: rechazar el sello sin consumir el QR hasta que se canjee.
- **Cambio de sellos requeridos:** qué pasa con las tarjetas en curso.
- **Ofertas:** email o push, y cómo da el cliente su consentimiento.
- **Alta de locales e invitación de empleados.**
- **Canje:** hoy es solo QR; un código numérico alternativo necesitaría límites de intentos estrictos.
