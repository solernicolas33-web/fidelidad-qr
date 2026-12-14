---
name: dynamic-qr-tokens
description: Ciclo de vida de los QR dinámicos de un solo uso con vencimiento de 60 segundos. Usar al implementar o cambiar la generación, visualización, escaneo, validación o canje de QR, tanto de sellos como de premios.
---

# QR dinámicos de un solo uso

## Dos propósitos
| | `stamp` (sumar sello) | `redeem` (canjear premio) |
|---|---|---|
| Emite | `staff` u `owner` del local | cliente dueño de una tarjeta completa |
| Muestra | pantalla del mostrador | celular del cliente |
| Consume | cliente autenticado | `staff` u `owner` del mismo local |
| Atado a | local y emisor | local y tarjeta |
| Efecto | +1 sello en la tarjeta de quien escanea | descuenta la meta de la tarjeta (`stamps_target`) |

El propósito queda fijado al emitir y se comprueba al consumir.

## Token
- 32 bytes aleatorios generados con CSPRNG (`extensions.gen_random_bytes(32)`), codificados en base64url.
- En la base se guarda solo el SHA-256. El valor original se devuelve una vez, al emisor.
- El QR contiene solo el token: sin ids, datos personales ni rol.
- `expires_at = now() + interval '60 seconds'`, calculado por la base. No se acepta ninguna fecha del navegador.
- Un solo token vigente por emisor en `stamp` y por tarjeta en `redeem`: emitir otro invalida el anterior.

## Consumo atómico
Una función (`private.consume_qr_token`), una transacción: validar, marcar como usado, escribir en `ledger` y actualizar `cards`.

```sql
select t.* into v_token
from public.qr_tokens t
where t.token_hash = extensions.digest(p_raw_token, 'sha256')
for update;
```

- Prohibido comprobar con un `select` sin `for update` y escribir después: dos escaneos simultáneos pasarían.
- El vencimiento se compara con `clock_timestamp()`; `now()` no avanza mientras se espera el bloqueo.
- Orden de bloqueo: siempre token y después tarjeta.
- El local sale del token, no de un parámetro del navegador.
- `stamp`: la tarjeta es la de `auth.uid()` en ese local; el cliente no la elige.
- `redeem`: comprobá que quien valida tenga rol en el local del token **antes** de consumirlo; bloqueá la tarjeta (`for update`) y comprobá el saldo.
- Si algo falla después de consumir, la transacción entera se revierte.

## Antifraude
- Nadie sella su propia tarjeta con un QR que emitió.
- Cada asiento guarda quién emitió y quién consumió.
- Límite de frecuencia para emitir e intentar consumir. Los intentos fallidos se registran devolviendo un estado, no lanzando una excepción que revierta el registro.
- La frecuencia máxima de sellos por tarjeta es configurable por local.

## API y UI
- El consumo es un `POST`; abrir una URL nunca consume.
- El token no va en logs, analítica ni parámetros de URL.
- Cliente: escáner dentro de la app (`getUserMedia`, requiere HTTPS), con mensaje útil si se niega la cámara. Una lectura dispara un solo envío.
- Emisor: cuenta regresiva basada en el `expires_at` del servidor, renovación cerca de los 50 s, y se detiene si la pantalla queda oculta. Sin conexión no se muestra un QR viejo.
- El emisor se entera del consumo (Realtime o consulta periódica) a través de un canal que respete RLS.
- Estados de `consume_qr_token`: `ok`, `invalid`, `expired`, `already_used`, `self_issued`, `card_full`, `cooldown`, `not_enough_stamps`, `rate_limited`. Un canje de otro local responde `invalid`.
- Estados de `issue_qr_token`: `ok`, `forbidden`, `invalid_purpose`, `not_enough_stamps`, `rate_limited`.

## RPC de las pantallas
- `qr_token_status(token)`: solo para quien lo emitió; `pending`, `consumed`, `revoked`, `expired` o `not_found`. Las pantallas la consultan cada 2 s.
- `redeem_qr_token(local, token)`: la usa el mostrador. Además de lo anterior devuelve `wrong_purpose`, para que un QR de sello nunca selle al empleado.
- El navegador llama a las RPC de QR directo, sin Server Actions: así el token no pasa por los logs de Next.

## Al terminar
Seguí la skill `security-verification`.
