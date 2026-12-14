-- Emisión y consumo de QR: permisos, estados y saldo.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

-- Utilidades y datos ficticios. Todo se revierte al final.
create schema tests;
grant usage on schema tests to anon, authenticated;

create function tests.login(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', 'a-owner@example.com', '{"full_name":"Dueña A","role":"owner"}'),
  ('a0000000-0000-0000-0000-000000000002', 'a-staff@example.com', '{}'),
  ('a0000000-0000-0000-0000-000000000003', 'a-customer@example.com', '{"name":"Cliente A","avatar_url":"javascript:alert(1)"}'),
  ('b0000000-0000-0000-0000-000000000001', 'b-owner@example.com', '{}'),
  ('b0000000-0000-0000-0000-000000000002', 'b-staff@example.com', '{}'),
  ('b0000000-0000-0000-0000-000000000003', 'b-customer@example.com', '{}');

insert into public.businesses (id, slug, name, stamps_required, reward_description) values
  ('a0000000-0000-0000-0000-00000000000a', 'local-a', 'Local A', 2, 'Café'),
  ('b0000000-0000-0000-0000-00000000000b', 'local-b', 'Local B', 2, 'Pizza');

insert into public.memberships (business_id, user_id, role) values
  ('a0000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000001', 'owner'),
  ('a0000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000002', 'staff'),
  ('a0000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000003', 'customer'),
  ('b0000000-0000-0000-0000-00000000000b', 'b0000000-0000-0000-0000-000000000001', 'owner'),
  ('b0000000-0000-0000-0000-00000000000b', 'b0000000-0000-0000-0000-000000000002', 'staff'),
  ('b0000000-0000-0000-0000-00000000000b', 'b0000000-0000-0000-0000-000000000003', 'customer');

insert into public.cards (id, business_id, customer_id, stamps_target) values
  ('a0000000-0000-0000-0000-0000000000ca', 'a0000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000003', 2),
  ('b0000000-0000-0000-0000-0000000000cb', 'b0000000-0000-0000-0000-00000000000b', 'b0000000-0000-0000-0000-000000000003', 2);

create table tests.tok (k text primary key, v text);
grant all on tests.tok to authenticated;

-- Emite con la sesión actual y guarda el token con una etiqueta.
create function tests.issue(p_k text, p_business uuid, p_purpose text) returns text language plpgsql as $$
declare r record;
begin
  select * into r from public.issue_qr_token(p_business, p_purpose);
  insert into tests.tok values (p_k, r.token) on conflict (k) do update set v = excluded.v;
  return r.status;
end $$;
create function tests.consume(p_k text) returns text language plpgsql as $$
begin
  return (select c.status from public.consume_qr_token((select v from tests.tok where k = p_k)) c);
end $$;

select no_plan();

-- Emisión -----------------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-000000000003');
select is(tests.issue('x', 'a0000000-0000-0000-0000-00000000000a', 'stamp'), 'forbidden', 'cliente no emite sellos');
select is(tests.issue('x', 'a0000000-0000-0000-0000-00000000000a', 'redeem'), 'not_enough_stamps', 'no hay canje con la tarjeta incompleta');
select is(tests.issue('x', 'b0000000-0000-0000-0000-00000000000b', 'redeem'), 'forbidden', 'no hay canje en un local sin tarjeta');
select is(tests.issue('x', 'a0000000-0000-0000-0000-00000000000a', 'otro'), 'invalid_purpose', 'propósito desconocido falla');
select tests.login('a0000000-0000-0000-0000-000000000002');
select is(tests.issue('x', 'b0000000-0000-0000-0000-00000000000b', 'stamp'), 'forbidden', 'empleado de A no emite en B');
select is(tests.issue('s0', 'a0000000-0000-0000-0000-00000000000a', 'stamp'), 'ok', 'empleado emite en su local');
select is(tests.issue('s1', 'a0000000-0000-0000-0000-00000000000a', 'stamp'), 'ok', 'empleado renueva el QR');
reset role;
select matches((select v from tests.tok where k = 's1'), '^[A-Za-z0-9_-]{43}$', 'token de 256 bits en base64url');
select is((select token_hash from public.qr_tokens where revoked_at is null),
  extensions.digest((select v from tests.tok where k = 's1'), 'sha256'), 'solo se guarda el SHA-256');
select is((select expires_at - created_at from public.qr_tokens where revoked_at is null), interval '60 seconds', 'vence a los 60 segundos');

-- Sellos ------------------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-000000000002');
select is(tests.consume('s1'), 'self_issued', 'empleado no se sella con su propio QR');
select tests.login('a0000000-0000-0000-0000-000000000003');
select is((select status from public.consume_qr_token('inventado')), 'invalid', 'token inexistente');
select is((select status from public.consume_qr_token(null)), 'invalid', 'token nulo');
select is(tests.consume('s0'), 'invalid', 'token revocado');
select results_eq($$ select status, purpose, card_id, current_stamps, stamps_target
                     from public.consume_qr_token((select v from tests.tok where k = 's1')) $$,
  $$ values ('ok', 'stamp', 'a0000000-0000-0000-0000-0000000000ca'::uuid, 1, 2) $$, 'cliente suma un sello');
select is(tests.consume('s1'), 'already_used', 'un token se usa una sola vez');
reset role;
select results_eq($$ select type, delta, actor_id, business_id from public.ledger $$,
  $$ values ('stamp', 1, 'a0000000-0000-0000-0000-000000000002'::uuid, 'a0000000-0000-0000-0000-00000000000a'::uuid) $$, 'un solo asiento, a nombre del empleado');

-- Vencimiento
select tests.login('a0000000-0000-0000-0000-000000000002');
select is(tests.issue('s2', 'a0000000-0000-0000-0000-00000000000a', 'stamp'), 'ok', 'emite otro');
reset role;
update public.qr_tokens set created_at = created_at - interval '61 seconds', expires_at = expires_at - interval '61 seconds'
  where consumed_at is null and revoked_at is null;
select tests.login('a0000000-0000-0000-0000-000000000003');
select is(tests.consume('s2'), 'expired', 'token vencido');

-- Espera entre sellos
reset role;
update public.businesses set stamp_cooldown_minutes = 5 where slug = 'local-a';
select tests.login('a0000000-0000-0000-0000-000000000002');
select is(tests.issue('s3', 'a0000000-0000-0000-0000-00000000000a', 'stamp'), 'ok', 'emite otro');
select tests.login('a0000000-0000-0000-0000-000000000003');
select is(tests.consume('s3'), 'cooldown', 'respeta la espera entre sellos');
reset role;
-- La meta en curso no cambia aunque el local la edite.
update public.businesses set stamp_cooldown_minutes = 0, stamps_required = 5 where slug = 'local-a';
select tests.login('a0000000-0000-0000-0000-000000000003');
select is(tests.consume('s3'), 'ok', 'el rechazo por espera no consumió el token');
select results_eq('select current_stamps, stamps_target from public.cards', 'values (2, 2)', 'tarjeta completa con su meta original');

-- Tarjeta completa
select tests.login('a0000000-0000-0000-0000-000000000002');
select is(tests.issue('s4', 'a0000000-0000-0000-0000-00000000000a', 'stamp'), 'ok', 'emite otro');
select tests.login('a0000000-0000-0000-0000-000000000003');
select is(tests.consume('s4'), 'card_full', 'tarjeta completa rechaza el sello');
reset role;
select is((select count(*)::int from public.qr_tokens where consumed_at is null and revoked_at is null), 1, 'y no consume el token');

-- Canje -------------------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-000000000003');
select is(tests.issue('r1', 'a0000000-0000-0000-0000-00000000000a', 'redeem'), 'ok', 'cliente emite el canje');
select is(tests.consume('r1'), 'invalid', 'cliente no valida su propio canje');
select tests.login('b0000000-0000-0000-0000-000000000002');
select is(tests.consume('r1'), 'invalid', 'empleado de B no valida un canje de A');
select tests.login('b0000000-0000-0000-0000-000000000003');
select is(tests.consume('r1'), 'invalid', 'otro cliente no valida un canje');
select tests.login('a0000000-0000-0000-0000-000000000002');
select results_eq($$ select status, purpose, current_stamps, stamps_target
                     from public.consume_qr_token((select v from tests.tok where k = 'r1')) $$,
  $$ values ('ok', 'redeem', 0, 5) $$, 'empleado valida: descuenta y toma la meta nueva');
select is(tests.consume('r1'), 'already_used', 'un canje no se repite');
reset role;
select results_eq($$ select delta, actor_id from public.ledger where type = 'redeem' $$,
  $$ values (-2, 'a0000000-0000-0000-0000-000000000002'::uuid) $$, 'el asiento descuenta la meta del ciclo');
select is((select total_redeemed from public.cards where id = 'a0000000-0000-0000-0000-0000000000ca'), 1, 'cuenta el canje');
select is((select sum(delta)::int from public.ledger where card_id = 'a0000000-0000-0000-0000-0000000000ca'),
  (select current_stamps from public.cards where id = 'a0000000-0000-0000-0000-0000000000ca'), 'el saldo coincide con ledger');

-- Saldo que baja entre emitir y validar
update public.cards set current_stamps = 5 where id = 'a0000000-0000-0000-0000-0000000000ca';
select tests.login('a0000000-0000-0000-0000-000000000003');
select is(tests.issue('r2', 'a0000000-0000-0000-0000-00000000000a', 'redeem'), 'ok', 'emite otro canje');
reset role;
update public.cards set current_stamps = 4 where id = 'a0000000-0000-0000-0000-0000000000ca';
select tests.login('a0000000-0000-0000-0000-000000000002');
select is(tests.consume('r2'), 'not_enough_stamps', 'el saldo se vuelve a comprobar al validar');
reset role;
select is((select current_stamps from public.cards where id = 'a0000000-0000-0000-0000-0000000000ca'), 4, 'y no descuenta nada');

-- Empleado con tarjeta propia
insert into public.cards (business_id, customer_id, stamps_target, current_stamps) values
  ('a0000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000002', 2, 2);
select tests.login('a0000000-0000-0000-0000-000000000002');
select is(tests.issue('r3', 'a0000000-0000-0000-0000-00000000000a', 'redeem'), 'ok', 'empleado emite el canje de su tarjeta');
select is(tests.consume('r3'), 'self_issued', 'pero no puede validarlo');
reset role;

-- Alta --------------------------------------------------------------------
select tests.login('b0000000-0000-0000-0000-000000000003');
select is((select status from public.join_business('no-existe')), 'not_found', 'local inexistente');
select is((select status from public.join_business('local-a')), 'ok', 'alta desde el QR fijo');
select is((select status from public.join_business('local-a')), 'ok', 'repetir el alta no falla');
select is((select count(*)::int from public.cards), 2, 'una tarjeta por local');
select tests.login('a0000000-0000-0000-0000-000000000002');
select is((select status from public.join_business('local-a')), 'ok', 'un empleado puede tener tarjeta');
select is((select role from public.memberships where user_id = 'a0000000-0000-0000-0000-000000000002'), 'staff', 'y conserva su rol');
select tests.login('b0000000-0000-0000-0000-000000000002');
select is(tests.issue('s5', 'b0000000-0000-0000-0000-00000000000b', 'stamp'), 'ok', 'B emite un sello');
select tests.login('a0000000-0000-0000-0000-000000000003');
select is(tests.consume('s5'), 'ok', 'el primer sello crea la tarjeta');
select is((select current_stamps from public.cards where business_id = 'b0000000-0000-0000-0000-00000000000b'), 1, 'y queda con un sello');

-- Empleado dado de baja
select tests.login('b0000000-0000-0000-0000-000000000002');
select is(tests.issue('s6', 'b0000000-0000-0000-0000-00000000000b', 'stamp'), 'ok', 'B emite otro');
reset role;
delete from public.memberships where user_id = 'b0000000-0000-0000-0000-000000000002';
select tests.login('b0000000-0000-0000-0000-000000000003');
select is(tests.consume('s6'), 'invalid', 'no vale el QR de un empleado dado de baja');

-- Límites de frecuencia ---------------------------------------------------
select tests.login('b0000000-0000-0000-0000-000000000001');
select is(tests.issue('x', 'b0000000-0000-0000-0000-00000000000b', 'stamp'), 'ok', 'emisión ' || n || ' de 10')
  from generate_series(1, 10) n;
select is(tests.issue('x', 'b0000000-0000-0000-0000-00000000000b', 'stamp'), 'rate_limited', 'la undécima emisión se rechaza');
select is((select c.status from public.consume_qr_token('malo' || n) c), 'invalid', 'intento fallido ' || n || ' de 10')
  from generate_series(1, 10) n;
select is((select status from public.consume_qr_token('malo')), 'rate_limited', 'el siguiente intento se bloquea');
reset role;

select * from finish();
rollback;
