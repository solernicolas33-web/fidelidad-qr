---
name: security-verification
description: Pruebas de aislamiento entre locales y de tokens QR. Usar antes de dar por terminado cualquier cambio de tablas, políticas RLS, funciones SQL, Storage, autenticación, permisos o QR.
---

# Verificación de seguridad

Una política mal escrita no da error: filtra datos. Probá lo permitido y, sobre todo, lo prohibido.

## Datos de prueba
Dos locales (A y B), cada uno con dueño, empleado y cliente, más un usuario anónimo. Datos ficticios, nunca de producción.

## Pruebas pgTAP (`supabase/tests/`, con `supabase test db`)
Aislamiento, para cada tabla:
- Cada rol lee y escribe lo que permite la matriz.
- Nadie de A lee, inserta, edita ni borra datos de B.
- Un `update` no puede mover una fila de A a B.
- Anónimo no accede.
- Nadie se asigna un rol a sí mismo ni escribe directo en `ledger` o `qr_tokens`.

Tokens:
- Vencido, ya usado y revocado fallan.
- Token de B validado por personal de A falla y no se consume.
- Propósito equivocado falla.
- Empleado no sella su propia tarjeta.
- Canje sin sellos suficientes no descuenta nada.

## Concurrencia
pgTAP usa una sola sesión y no la prueba. Escribí un test aparte que consuma el mismo token desde dos conexiones a la vez: exactamente una gana y queda un solo asiento.

## Revisión
- Advisors de seguridad de Supabase sin avisos nuevos sin justificar.
- Ninguna tabla expuesta con RLS desactivado.
- La clave secreta no aparece en el bundle del cliente ni con prefijo `NEXT_PUBLIC_`.
- Para todo esto no hace falta abrir `.env.local`, y no está permitido.

## Informe
Decí qué se ejecutó y su resultado. Si algo no se pudo correr (por ejemplo, sin Docker), decilo: queda como no verificado.
