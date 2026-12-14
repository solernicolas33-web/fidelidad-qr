---
name: supabase-multitenant-rls
description: Reglas de aislamiento multi-tenant y RLS en Supabase para este proyecto. Usar al crear o cambiar tablas, migraciones, políticas, funciones SQL, buckets de Storage o código que consulte o escriba datos, y al definir permisos de cliente, empleado o dueño.
---

# Multi-tenant y RLS

## Cada tabla nueva
En la misma migración:
1. `business_id uuid not null` con clave foránea, si el dato pertenece a un local.
2. `alter table ... enable row level security;`
3. `revoke all` a `anon` y `authenticated`, y `grant` explícito de lo mínimo que cada rol necesita.
4. Políticas separadas por operación, con `to authenticated`.
5. Índice en las columnas que usan las políticas.

Sin política no hay acceso: agregá solo lo que la matriz permite.

## Matriz
| Recurso | cliente (`customer`) | empleado (`staff`) | dueño (`owner`) |
|---|---|---|---|
| `profiles` | lee y edita el propio | lee y edita el propio | lee y edita el propio |
| `businesses` | lee los locales donde tiene tarjeta | lee el suyo | lee y edita el suyo |
| `cards` | lee las propias | lee las de su local | lee las de su local |
| `ledger` | lee lo propio | lee su local; escribe vía RPC | lee su local; escribe vía RPC (anulaciones: pendiente) |
| `memberships` | lee la propia | lee la propia | lee las de su local y quita `staff` (invitar: pendiente) |
| `qr_tokens` | solo vía RPC | solo vía RPC | solo vía RPC |
| `offers` | lee las activas de su segmento | lee las de su local | gestiona las de su local |

La vista pública de un local para el alta expone solo nombre y marca.

## Políticas
- El rol se consulta en `memberships`. Nunca en `user_metadata`, que el usuario puede editar.
- `(select auth.uid())` en lugar de `auth.uid()`, para que se evalúe una vez por consulta.
- `update` lleva `using` y `with check`, para que una fila no pueda moverse a otro local.
- RLS filtra filas, no columnas: para limitar columnas usá `grant` por columna o una función.
- Las vistas llevan `security_invoker = true`.

## Funciones
Las consultas de pertenencia van en una función auxiliar, para evitar políticas recursivas sobre `memberships`:

```sql
create schema if not exists private;
grant usage on schema private to authenticated;

create function private.has_role(p_business uuid, p_roles text[])
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.business_id = p_business
      and m.user_id = (select auth.uid())
      and m.role = any (p_roles)
  );
$$;

revoke execute on function private.has_role(uuid, text[]) from public;
grant execute on function private.has_role(uuid, text[]) to authenticated;
```

- `security definer` solo en el schema `private` (no expuesto), con `set search_path = ''` y nombres calificados.
- Las RPC que llama la app viven en `public` como envoltorios `security invoker` de la función privada.
- Toda función privada que escribe comprueba `auth.uid()` y la pertenencia: se salta RLS.
- A toda función nueva se le revoca `execute` de `public` y `anon`, y se concede a quien corresponda.

## Servidor y claves
- La clave secreta se usa solo en código de servidor, en un módulo con `import "server-only"`. Se salta RLS: usala únicamente cuando la sesión del usuario no alcance, y comprobá el permiso a mano.
- La identidad se verifica con `getClaims()` o `getUser()`, nunca con `getSession()`.
- Cada Server Action y Route Handler valida identidad y entrada por su cuenta.
- Las respuestas con datos de un usuario no se guardan en cachés compartidas.

## Storage
- Ruta `{business_id}/logo` y `{business_id}/banner`.
- Bucket `store-assets`, público por URL y sin política `select` para `anon`, que permitiría listar todo; subir, reemplazar y borrar solo el dueño de ese `business_id`.
- El bucket limita tipo (`image/png`, `image/jpeg`, `image/webp`) y tamaño.

## Al terminar
Seguí la skill `security-verification`.
