-- Aislamiento entre locales, permisos por rol y Storage.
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

insert into public.offers (business_id, title, body, target_segment, active) values
  ('a0000000-0000-0000-0000-00000000000a', 'A todos', 'x', 'all', true),
  ('a0000000-0000-0000-0000-00000000000a', 'A completos', 'x', 'reward_ready', true),
  ('a0000000-0000-0000-0000-00000000000a', 'A inactiva', 'x', 'all', false),
  ('b0000000-0000-0000-0000-00000000000b', 'B todos', 'x', 'all', true);

insert into public.qr_tokens (id, business_id, token_hash, purpose, issued_by, consumed_at, consumed_by) values
  ('a0000000-0000-0000-0000-0000000000f1', 'a0000000-0000-0000-0000-00000000000a', extensions.digest('a', 'sha256'), 'stamp',
   'a0000000-0000-0000-0000-000000000002', now(), 'a0000000-0000-0000-0000-000000000003'),
  ('b0000000-0000-0000-0000-0000000000f1', 'b0000000-0000-0000-0000-00000000000b', extensions.digest('b', 'sha256'), 'stamp',
   'b0000000-0000-0000-0000-000000000002', now(), 'b0000000-0000-0000-0000-000000000003');
insert into public.ledger (business_id, card_id, actor_id, type, delta, token_id) values
  ('a0000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-0000000000ca', 'a0000000-0000-0000-0000-000000000002', 'stamp', 1, 'a0000000-0000-0000-0000-0000000000f1'),
  ('b0000000-0000-0000-0000-00000000000b', 'b0000000-0000-0000-0000-0000000000cb', 'b0000000-0000-0000-0000-000000000002', 'stamp', 1, 'b0000000-0000-0000-0000-0000000000f1');

insert into storage.objects (bucket_id, name) values
  ('store-assets', 'a0000000-0000-0000-0000-00000000000a/logo.png'),
  ('store-assets', 'b0000000-0000-0000-0000-00000000000b/logo.png');

select no_plan();

-- Estructura --------------------------------------------------------------
select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname in ('public', 'private') and c.relkind = 'r' and not c.relrowsecurity $$,
  'toda tabla tiene RLS activado');
select is_empty(
  $$ select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prosecdef $$,
  'public no tiene funciones security definer');
select is_empty(
  $$ select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'private' and not coalesce(p.proconfig::text like '%search_path%', false) $$,
  'toda función privada fija search_path');
select is_empty(
  $$ select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where (n.nspname = 'private' or p.proname in ('join_business', 'issue_qr_token', 'consume_qr_token'))
       and has_function_privilege('anon', p.oid, 'execute') $$,
  'anon no ejecuta ninguna función');

-- Perfil automático -------------------------------------------------------
select is_empty(
  $$ select u.id from auth.users u left join public.profiles p on p.id = u.id where p.id is null $$,
  'cada usuario tiene perfil');
select is((select full_name from public.profiles where id = 'a0000000-0000-0000-0000-000000000003'), 'Cliente A', 'toma el nombre del proveedor');
select is((select avatar_url from public.profiles where id = 'a0000000-0000-0000-0000-000000000003'), null, 'descarta un avatar inválido');

-- Validaciones ------------------------------------------------------------
select throws_ok($$ update public.businesses set primary_color = 'red' where slug = 'local-a' $$, '23514', null, 'color no hexadecimal falla');
select throws_ok($$ insert into public.memberships (business_id, user_id, role)
  values ('a0000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000002', 'owner') $$, '23505', null, 'un solo rol por local');
select throws_ok($$ update public.ledger set delta = 1 $$, '42501', null, 'ledger no se edita ni como administrador');
select throws_ok($$ delete from public.ledger $$, '42501', null, 'ledger no se borra ni como administrador');
select throws_ok($$ truncate public.ledger $$, '42501', null, 'ledger no se trunca');
insert into public.qr_tokens (id, business_id, token_hash, purpose, issued_by) values
  ('a0000000-0000-0000-0000-0000000000f2', 'a0000000-0000-0000-0000-00000000000a', extensions.digest('c', 'sha256'), 'stamp', 'a0000000-0000-0000-0000-000000000002');
select throws_ok($$ insert into public.ledger (business_id, card_id, actor_id, type, delta, token_id) values
  ('a0000000-0000-0000-0000-00000000000a', 'b0000000-0000-0000-0000-0000000000cb', 'a0000000-0000-0000-0000-000000000002', 'stamp', 1, 'a0000000-0000-0000-0000-0000000000f2') $$,
  '23503', null, 'un asiento no mezcla locales');

-- Anónimo -----------------------------------------------------------------
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select throws_ok('select * from public.' || t, '42501', null, 'anon no lee ' || t)
  from unnest(array['profiles','businesses','memberships','cards','qr_tokens','ledger','offers']) t;
select throws_ok($$ select * from public.consume_qr_token('x') $$, '42501', null, 'anon no consume');
select is((select count(*)::int from storage.objects), 0, 'anon no lista archivos');
reset role;

-- Cliente de A ------------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-000000000003');
select results_eq('select id from public.profiles', $$ values ('a0000000-0000-0000-0000-000000000003'::uuid) $$, 'cliente ve solo su perfil');
select results_eq('select slug from public.businesses', $$ values ('local-a') $$, 'cliente ve solo su local');
select results_eq('select user_id from public.memberships', $$ values ('a0000000-0000-0000-0000-000000000003'::uuid) $$, 'cliente ve solo su membresía');
select results_eq('select id from public.cards', $$ values ('a0000000-0000-0000-0000-0000000000ca'::uuid) $$, 'cliente ve solo su tarjeta');
select results_eq('select card_id from public.ledger', $$ values ('a0000000-0000-0000-0000-0000000000ca'::uuid) $$, 'cliente ve solo sus movimientos');
select results_eq('select title from public.offers', $$ values ('A todos') $$, 'cliente ve solo ofertas activas de su segmento');
select throws_ok($$ update public.memberships set role = 'owner' $$, '42501', null, 'cliente no se asigna un rol');
select throws_ok($$ insert into public.memberships (business_id, user_id, role) values
  ('b0000000-0000-0000-0000-00000000000b', 'a0000000-0000-0000-0000-000000000003', 'owner') $$, '42501', null, 'cliente no crea una membresía');
select throws_ok($$ update public.cards set current_stamps = 2 $$, '42501', null, 'cliente no edita su saldo');
select throws_ok($$ insert into public.cards (business_id, customer_id, stamps_target) values
  ('b0000000-0000-0000-0000-00000000000b', 'a0000000-0000-0000-0000-000000000003', 1) $$, '42501', null, 'cliente no inserta tarjetas');
select throws_ok($$ select private.ensure_card('b0000000-0000-0000-0000-00000000000b', 'a0000000-0000-0000-0000-000000000003') $$, '42501', null, 'cliente no llama a la función interna');
select throws_ok($$ select * from private.qr_attempts $$, '42501', null, 'cliente no ve los intentos');
select throws_ok($$ select * from public.qr_tokens $$, '42501', null, 'cliente no lee tokens');
select is_empty($$ update public.businesses set name = 'X' returning id $$, 'cliente no edita el local');
select throws_ok($$ insert into public.offers (business_id, title, body) values
  ('a0000000-0000-0000-0000-00000000000a', 'x', 'x') $$, '42501', null, 'cliente no crea ofertas');
select is_empty($$ update public.profiles set full_name = 'X' where id = 'a0000000-0000-0000-0000-000000000001' returning id $$, 'cliente no edita un perfil ajeno');
select lives_ok($$ update public.profiles set phone = '+54 11 5555-0000' $$, 'cliente edita su teléfono');
select throws_ok($$ insert into storage.objects (bucket_id, name) values
  ('store-assets', 'a0000000-0000-0000-0000-00000000000a/banner.png') $$, '42501', null, 'cliente no sube archivos');
reset role;

-- Empleado de A -----------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-000000000002');
select results_eq('select slug from public.businesses', $$ values ('local-a') $$, 'empleado ve solo su local');
select results_eq('select user_id from public.memberships', $$ values ('a0000000-0000-0000-0000-000000000002'::uuid) $$, 'empleado ve solo su membresía');
select results_eq('select id from public.cards', $$ values ('a0000000-0000-0000-0000-0000000000ca'::uuid) $$, 'empleado ve solo tarjetas de su local');
select results_eq('select card_id from public.ledger', $$ values ('a0000000-0000-0000-0000-0000000000ca'::uuid) $$, 'empleado ve solo movimientos de su local');
select is((select count(*)::int from public.offers), 3, 'empleado ve todas las ofertas de su local');
select is_empty($$ update public.businesses set name = 'X' returning id $$, 'empleado no edita el local');
select is_empty($$ update public.offers set title = 'X' returning id $$, 'empleado no edita ofertas');
select is_empty($$ delete from public.offers returning id $$, 'empleado no borra ofertas');
select is_empty($$ delete from public.memberships returning id $$, 'empleado no borra membresías');
select throws_ok('select * from public.qr_tokens', '42501', null, 'empleado no lee tokens');
select throws_ok($$ insert into public.qr_tokens (business_id, token_hash, purpose, issued_by) values
  ('a0000000-0000-0000-0000-00000000000a', decode(repeat('00', 32), 'hex'), 'stamp', 'a0000000-0000-0000-0000-000000000002') $$, '42501', null, 'empleado no inserta tokens');
select throws_ok($$ insert into public.ledger (business_id, card_id, actor_id, type, delta, token_id) values
  ('a0000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-0000000000ca', 'a0000000-0000-0000-0000-000000000002', 'stamp', 1, gen_random_uuid()) $$, '42501', null, 'empleado no inserta en ledger');
select throws_ok('delete from public.ledger', '42501', null, 'empleado no borra ledger');
select throws_ok($$ insert into storage.objects (bucket_id, name) values
  ('store-assets', 'a0000000-0000-0000-0000-00000000000a/banner.png') $$, '42501', null, 'empleado no sube archivos');
reset role;

-- Dueño de A --------------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.memberships), 3, 'dueño ve las membresías de su local');
select results_eq($$ update public.businesses set primary_color = '#AABBCC' returning slug $$, $$ values ('local-a') $$, 'dueño edita solo su local');
select throws_ok($$ update public.businesses set slug = 'otro' $$, '42501', null, 'dueño no cambia el slug');
select lives_ok($$ insert into public.offers (business_id, title, body) values
  ('a0000000-0000-0000-0000-00000000000a', 'Nueva', 'x') $$, 'dueño crea ofertas en su local');
select throws_ok($$ insert into public.offers (business_id, title, body) values
  ('b0000000-0000-0000-0000-00000000000b', 'x', 'x') $$, '42501', null, 'dueño no crea ofertas en otro local');
select throws_ok($$ update public.offers set business_id = 'b0000000-0000-0000-0000-00000000000b' $$, '42501', null, 'una oferta no se mueve de local');
select is_empty($$ delete from public.offers where business_id = 'b0000000-0000-0000-0000-00000000000b' returning id $$, 'dueño no borra ofertas de otro local');
select throws_ok($$ insert into public.memberships (business_id, user_id, role) values
  ('b0000000-0000-0000-0000-00000000000b', 'a0000000-0000-0000-0000-000000000001', 'owner') $$, '42501', null, 'dueño no entra en otro local');
select throws_ok($$ update public.cards set current_stamps = 2 $$, '42501', null, 'dueño no edita saldos');
select results_eq($$ delete from public.memberships returning user_id $$,
  $$ values ('a0000000-0000-0000-0000-000000000002'::uuid) $$, 'dueño solo quita empleados de su local');
select results_eq('select name from storage.objects', $$ values ('a0000000-0000-0000-0000-00000000000a/logo.png') $$, 'dueño ve solo sus archivos');
select lives_ok($$ insert into storage.objects (bucket_id, name) values
  ('store-assets', 'a0000000-0000-0000-0000-00000000000a/banner.png') $$, 'dueño sube en su carpeta');
select throws_ok(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'store-assets', p), '42501', null, 'dueño no sube en ' || p)
  from unnest(array['b0000000-0000-0000-0000-00000000000b/x.png', 'no-es-uuid/x.png', 'x.png',
                    '/a0000000-0000-0000-0000-00000000000a/x.png', 'a0000000-0000-0000-0000-00000000000a']) p;
select throws_ok($$ update storage.objects set name = 'b0000000-0000-0000-0000-00000000000b/x.png'
  where name like '%/banner.png' $$, '42501', null, 'un archivo no se mueve a otra carpeta');
reset role;

select * from finish();
rollback;
