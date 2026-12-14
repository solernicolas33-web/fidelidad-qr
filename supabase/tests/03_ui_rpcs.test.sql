-- RPC de las pantallas: estado del QR, canje acotado al local y equipo.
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
create function tests.issue(p_k text, p_business uuid, p_purpose text) returns text language plpgsql as $$
declare r record;
begin
  select * into r from public.issue_qr_token(p_business, p_purpose);
  insert into tests.tok values (p_k, r.token) on conflict (k) do update set v = excluded.v;
  return r.status;
end $$;
create function tests.status(p_k text) returns text language plpgsql as $$
begin
  return (select s.status from public.qr_token_status((select v from tests.tok where k = p_k)) s);
end $$;
create function tests.redeem(p_k text, p_business uuid) returns text language plpgsql as $$
begin
  return (select r.status from public.redeem_qr_token(p_business, (select v from tests.tok where k = p_k)) r);
end $$;

select no_plan();

select is_empty(
  $$ select p.proname from pg_proc p where p.proname in ('qr_token_status', 'redeem_qr_token', 'list_team')
       and has_function_privilege('anon', p.oid, 'execute') $$,
  'anon no ejecuta las RPC nuevas');

-- Estado del QR ------------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-000000000002');
select is(tests.issue('s1', 'a0000000-0000-0000-0000-00000000000a', 'stamp'), 'ok', 'emite');
select is(tests.status('s1'), 'pending', 'pendiente');
select ok((select seconds_left between 1 and 60 from public.qr_token_status((select v from tests.tok where k = 's1'))), 'segundos restantes');
select tests.login('a0000000-0000-0000-0000-000000000001');
select is(tests.status('s1'), 'not_found', 'otra persona del local no ve el estado');

-- El mostrador no consume un sello desde "validar canje" --------------------
select is(tests.redeem('s1', 'a0000000-0000-0000-0000-00000000000a'), 'wrong_purpose', 'un QR de sello no sirve como canje');
select tests.login('a0000000-0000-0000-0000-000000000002');
select is(tests.status('s1'), 'pending', 'y no se consumió');
select tests.login('a0000000-0000-0000-0000-000000000003');
select is((select status from public.consume_qr_token((select v from tests.tok where k = 's1'))), 'ok', 'cliente suma');
select tests.login('a0000000-0000-0000-0000-000000000002');
select is(tests.status('s1'), 'consumed', 'el emisor ve que se usó');
select is(tests.issue('s2', 'a0000000-0000-0000-0000-00000000000a', 'stamp'), 'ok', 'emite otro');
select is(tests.issue('s3', 'a0000000-0000-0000-0000-00000000000a', 'stamp'), 'ok', 'y otro');
select is(tests.status('s2'), 'revoked', 'el anterior queda revocado');

-- Canje ---------------------------------------------------------------------
reset role;
update public.cards set current_stamps = 2 where id = 'a0000000-0000-0000-0000-0000000000ca';
select tests.login('a0000000-0000-0000-0000-000000000003');
select is(tests.issue('r1', 'a0000000-0000-0000-0000-00000000000a', 'redeem'), 'ok', 'cliente emite el canje');
select is(tests.redeem('r1', 'a0000000-0000-0000-0000-00000000000a'), 'invalid', 'un cliente no valida');
select tests.login('b0000000-0000-0000-0000-000000000002');
select is(tests.redeem('r1', 'b0000000-0000-0000-0000-00000000000b'), 'invalid', 'otro local no lo valida como propio');
select is(tests.redeem('r1', 'a0000000-0000-0000-0000-00000000000a'), 'invalid', 'ni diciendo que es de A');
select tests.login('a0000000-0000-0000-0000-000000000002');
select is(tests.redeem('r1', 'a0000000-0000-0000-0000-00000000000a'), 'ok', 'empleado de A valida');
select is(tests.redeem('r1', 'a0000000-0000-0000-0000-00000000000a'), 'already_used', 'una sola vez');
select is((select status from public.redeem_qr_token('a0000000-0000-0000-0000-00000000000a', 'inventado')), 'invalid', 'token inexistente');

-- Equipo --------------------------------------------------------------------
select is_empty($$ select * from public.list_team('a0000000-0000-0000-0000-00000000000a') $$, 'empleado no lista el equipo');
select tests.login('a0000000-0000-0000-0000-000000000001');
select results_eq($$ select role from public.list_team('a0000000-0000-0000-0000-00000000000a') $$,
  $$ values ('owner'), ('staff') $$, 'dueño ve dueño y empleados, sin clientes');
select is_empty($$ select * from public.list_team('b0000000-0000-0000-0000-00000000000b') $$, 'dueño de A no lista el equipo de B');
reset role;

select * from finish();
rollback;
