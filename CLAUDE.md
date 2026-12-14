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
| cliente (`customer`) | Ver su tarjeta de cada local con la marca del local, escanear QR de sellos, mostrar su QR de canje. |
| empleado (`staff`) | Generar el QR de sello y validar canjes, solo en su local. |
| dueño (`owner`) | Configurar nombre, logo, banner, color, cantidad de sellos y premio; gestionar empleados; ver métricas; enviar ofertas. También puede hacer lo del empleado. |

El rol sale de `memberships`, con un solo rol por usuario y local. La fila `customer` es informativa: lo que habilita a un cliente es su tarjeta, así que un empleado también puede tener una.

## Flujos
1. **Alta del cliente:** login con Google; la tarjeta se crea para el par (usuario, local) con `join_business(slug)` desde un QR fijo que no da sellos, o con el primer sello.
2. **Sumar sello:** el empleado genera un QR, el cliente lo escanea desde la app y la base registra el sello. La pantalla del empleado avisa que se usó.
3. **Canjear premio:** el cliente con la tarjeta completa muestra su QR de canje, el empleado lo valida y los sellos se descuentan en la misma transacción.
4. **Configurar local:** el dueño edita marca y programa; las pantallas del cliente lo reflejan.

Todo QR vence a los **60 segundos** y se usa **una sola vez**.

## Modelo de dominio
| Tabla | Contenido |
|---|---|
| `profiles` | Nombre, avatar y teléfono opcional; se crea al registrarse |
| `businesses` | Local: nombre, slug, logo, banner, color, sellos requeridos, premio, espera entre sellos |
| `memberships` | (usuario, local, rol) |
| `cards` | Tarjeta de un cliente en un local, con su saldo y la meta del ciclo (`stamps_target`) |
| `qr_tokens` | Hash del token, propósito, local, emisor, vencimiento, uso |
| `ledger` | Historial *append-only* de sellos, canjes y anulaciones |
| `offers` | Ofertas que envía el dueño |

El saldo de una tarjeta se deriva de `ledger`. Si se guarda en caché, solo lo actualiza la misma función que escribe el asiento.

## Invariantes de seguridad
1. RLS activado en toda tabla expuesta, en la misma migración que la crea.
2. Ningún dato de un local es visible o editable desde otro.
3. El navegador nunca escribe directo en `cards`, `ledger` ni `qr_tokens`.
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

## Comandos
| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Compilación de producción, incluye chequeo de tipos |
| `npm run lint` | ESLint |

## Decisiones tomadas
- **Tarjeta completa:** se rechaza el sello (`card_full`) sin consumir el QR hasta que se canjee.
- **Cliente nuevo:** un QR fijo de alta que no da sellos. Un sello válido también crea la tarjeta.
- **Cambio de sellos requeridos:** cada tarjeta conserva su meta hasta canjear; después toma la nueva.

## Decisiones abiertas
Preguntá antes de implementar cualquiera de estas:
- **Ofertas:** email o push, y cómo da el cliente su consentimiento.
- **Alta de locales e invitación de empleados.** Por ahora se cargan desde el SQL Editor.
- **Anulaciones en `ledger`:** hoy solo hay `stamp` y `redeem`.
- **Borrado de cuentas:** el historial impide borrar usuarios con movimientos; falta un proceso de anonimización.
- **Canje:** hoy es solo QR; un código numérico alternativo necesitaría límites de intentos estrictos.
