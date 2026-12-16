-- QR de varios sellos: rango, saldo, historial, permisos y aislamiento.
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
  ('a0000000-0000-0000-0000-000000000002', 'a-staff@example.com', '{}'),
  ('a0000000-0000-0000-0000-000000000003', 'a-customer@example.com', '{}'),
  ('b0000000-0000-0000-0000-000000000002', 'b-staff@example.com', '{}');

insert into public.businesses (id, slug, name, stamps_required, reward_description) values
  ('a0000000-0000-0000-0000-00000000000a', 'local-a', 'Local A', 10, 'Café'),
  ('b0000000-0000-0000-0000-00000000000b', 'local-b', 'Local B', 10, 'Pizza');

insert into public.memberships (business_id, user_id, role) values
  ('a0000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000002', 'staff'),
  ('b0000000-0000-0000-0000-00000000000b', 'b0000000-0000-0000-0000-000000000002', 'staff');

create table tests.tok (k text primary key, v text);
grant all on tests.tok to authenticated;
create function tests.issue(p_k text, p_count integer) returns text language plpgsql as $$
declare r record;
begin
  select * into r from public.issue_qr_token('a0000000-0000-0000-0000-00000000000a', 'stamp', p_count);
  insert into tests.tok values (p_k, r.token) on conflict (k) do update set v = excluded.v;
  return r.status;
end $$;
create function tests.consume(p_k text) returns text language plpgsql as $$
begin
  return (select c.status || ':' || coalesce(c.stamps_added::text, '-') || ':' || coalesce(c.current_stamps::text, '-')
          from public.consume_qr_token((select v from tests.tok where k = p_k)) c);
end $$;

select no_plan();

select is_empty(
  $$ select p.proname from pg_proc p where p.proname in ('issue_qr_token', 'consume_qr_token')
       and has_function_privilege('anon', p.oid, 'execute') $$,
  'anon no ejecuta las RPC');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname = 'issue_qr_token'), 1, 'una sola firma de emisión');

-- Rango y permisos ----------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-000000000002');
select throws_ok($$ select tests.issue('x', 0) $$, '22023', null, '0 sellos falla');
select throws_ok($$ select tests.issue('x', 11) $$, '22023', null, '11 sellos falla');
select throws_ok($$ select tests.issue('x', null) $$, '22023', null, 'nulo falla');
select tests.login('b0000000-0000-0000-0000-000000000002');
select is(tests.issue('x', 5), 'forbidden', 'personal de B no emite en A');
select tests.login('a0000000-0000-0000-0000-000000000003');
select is(tests.issue('x', 5), 'forbidden', 'un cliente no emite sellos');

-- Suma ----------------------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-000000000002');
select is(tests.issue('s1', 7), 'ok', 'emite 7');
select tests.login('a0000000-0000-0000-0000-000000000003');
select is(tests.consume('s1'), 'ok:7:7', 'suma 7');
select is(tests.consume('s1'), 'already_used:-:-', 'una sola vez');

-- No entra en la tarjeta ----------------------------------------------------
select tests.login('a0000000-0000-0000-0000-000000000002');
select is(tests.issue('s2', 4), 'ok', 'emite 4');
select tests.login('a0000000-0000-0000-0000-000000000003');
select is(tests.consume('s2'), 'exceeds_target:-:-', 'no entran 4 en 3 lugares');
reset role;
select is((select consumed_at from public.qr_tokens where stamps_count = 4), null, 'y no consume el token');
select is((select current_stamps from public.cards), 7, 'ni cambia el saldo');

-- Sin el parámetro: un sello ------------------------------------------------
select tests.login('a0000000-0000-0000-0000-000000000002');
insert into tests.tok
  select 's3', token from public.issue_qr_token('a0000000-0000-0000-0000-00000000000a', 'stamp');
select tests.login('a0000000-0000-0000-0000-000000000003');
select is(tests.consume('s3'), 'ok:1:8', 'por defecto suma 1');

reset role;
select results_eq($$ select delta from public.ledger order by created_at $$,
  $$ values (7), (1) $$, 'el historial registra la cantidad exacta');

-- Canje: no informa sellos sumados -------------------------------------------
update public.cards set current_stamps = 10;
select tests.login('a0000000-0000-0000-0000-000000000003');
insert into tests.tok
  select 'r1', token from public.issue_qr_token('a0000000-0000-0000-0000-00000000000a', 'redeem', 9);
reset role;
select is((select stamps_count from public.qr_tokens where purpose = 'redeem'), 1, 'el canje ignora la cantidad');
select tests.login('a0000000-0000-0000-0000-000000000002');
select is(tests.consume('r1'), 'ok:0:0', 'canje por consumo directo');

reset role;
select * from finish();
rollback;
