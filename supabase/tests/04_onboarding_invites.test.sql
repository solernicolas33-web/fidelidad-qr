-- Alta de locales e invitación de empleados: permisos, estados y aislamiento.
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
  ('a0000000-0000-0000-0000-000000000001', 'a-owner@example.com', '{}'),
  ('a0000000-0000-0000-0000-000000000002', 'a-staff@example.com', '{}'),
  ('a0000000-0000-0000-0000-000000000003', 'a-customer@example.com', '{}'),
  ('b0000000-0000-0000-0000-000000000001', 'b-owner@example.com', '{}'),
  ('b0000000-0000-0000-0000-000000000002', 'b-staff@example.com', '{}'),
  ('c0000000-0000-0000-0000-000000000001', 'nuevo-1@example.com', '{"role":"owner"}'),
  ('c0000000-0000-0000-0000-000000000002', 'nuevo-2@example.com', '{}');

insert into public.businesses (id, slug, name, stamps_required, reward_description) values
  ('a0000000-0000-0000-0000-00000000000a', 'local-a', 'Local A', 2, 'Café'),
  ('b0000000-0000-0000-0000-00000000000b', 'local-b', 'Local B', 2, 'Pizza');

insert into public.memberships (business_id, user_id, role) values
  ('a0000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000001', 'owner'),
  ('a0000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000002', 'staff'),
  ('a0000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000003', 'customer'),
  ('b0000000-0000-0000-0000-00000000000b', 'b0000000-0000-0000-0000-000000000001', 'owner'),
  ('b0000000-0000-0000-0000-00000000000b', 'b0000000-0000-0000-0000-000000000002', 'staff');

insert into public.cards (business_id, customer_id, stamps_target) values
  ('a0000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000003', 2);

create table tests.tok (k text primary key, v text);
grant all on tests.tok to authenticated;

create function tests.create(p_slug text, p_color text default '#112233', p_stamps integer default 8)
returns text language plpgsql as $$
begin
  return (select c.status from public.create_business('Nuevo', p_slug, p_color, p_stamps, 'Premio') c);
end $$;
create function tests.invite(p_k text, p_business uuid) returns text language plpgsql as $$
declare r record;
begin
  select * into r from public.create_staff_invite(p_business);
  insert into tests.tok values (p_k, r.token) on conflict (k) do update set v = excluded.v;
  return r.status;
end $$;
create function tests.accept(p_k text) returns text language plpgsql as $$
begin
  return (select a.status from public.accept_staff_invite((select v from tests.tok where k = p_k)) a);
end $$;
create function tests.preview(p_k text) returns text language plpgsql as $$
begin
  return (select p.status from public.staff_invite_preview((select v from tests.tok where k = p_k)) p);
end $$;
-- Sin RLS: para comprobar qué quedó guardado.
create function tests.role_of(p_business uuid, p_user uuid) returns text
language sql security definer as $$
  select role from public.memberships where business_id = p_business and user_id = p_user;
$$;

select no_plan();

-- Permisos ------------------------------------------------------------------
select is_empty(
  $$ select p.oid::regprocedure::text from pg_proc p
     where p.proname in ('create_business', 'create_staff_invite', 'staff_invite_preview', 'accept_staff_invite')
       and has_function_privilege('anon', p.oid, 'execute') $$,
  'anon no ejecuta las RPC nuevas');
select ok(
  (select relrowsecurity from pg_class where oid = 'public.business_invites'::regclass),
  'business_invites tiene RLS');

select tests.login('a0000000-0000-0000-0000-000000000001');
select throws_ok('select * from public.business_invites', '42501', null, 'ni el dueño lee invitaciones');
select throws_ok(
  $$ insert into public.business_invites (business_id, token_hash, created_by)
     values ('a0000000-0000-0000-0000-00000000000a', sha256('x'), 'a0000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'ni las inserta');

-- Alta de local -------------------------------------------------------------
select tests.login('c0000000-0000-0000-0000-000000000001');
select throws_ok(
  $$ insert into public.businesses (slug, name, reward_description) values ('directo', 'X', 'Y') $$,
  '42501', null, 'no se inserta un local sin la RPC');
select is(tests.create('cafe-nuevo'), 'ok', 'crea el local');
select is(
  (select tests.role_of(id, 'c0000000-0000-0000-0000-000000000001') from public.businesses where slug = 'cafe-nuevo'),
  'owner', 'quien lo crea es dueño y puede leerlo');
select is(tests.create('cafe-nuevo'), 'slug_taken', 'slug repetido por la misma persona');
select tests.login('c0000000-0000-0000-0000-000000000002');
select is(tests.create('cafe-nuevo'), 'slug_taken', 'slug repetido por otra persona');
select is(tests.create('local-a'), 'slug_taken', 'slug de un local existente');
select is_empty($$ select 1 from public.businesses $$, 'un rechazo no da acceso a ningún local');
select is(tests.create('Con-Mayusculas'), 'invalid_input', 'mayúsculas');
select is(tests.create('con espacio'), 'invalid_input', 'espacios');
select is(tests.create('-guion'), 'invalid_input', 'guion al inicio');
select is(tests.create('x'), 'invalid_input', 'slug muy corto');
select is(tests.create(null), 'invalid_input', 'slug nulo');
select is(tests.create('color-malo', 'rojo'), 'invalid_input', 'color no hexadecimal');
select is(tests.create('color-corto', '#FFF'), 'invalid_input', 'color de 3 dígitos');
select is(tests.create('cero', '#112233', 0), 'invalid_input', '0 sellos');
select is(tests.create('muchos', '#112233', 51), 'invalid_input', '51 sellos');
select is(tests.create('uno', '#112233', 1), 'ok', '1 sello');
select is(tests.create('cincuenta', '#112233', 50), 'ok', '50 sellos');

-- Emisión de invitaciones ---------------------------------------------------
select tests.login('a0000000-0000-0000-0000-000000000002');
select is(tests.invite('x', 'a0000000-0000-0000-0000-00000000000a'), 'forbidden', 'empleado no invita');
select tests.login('a0000000-0000-0000-0000-000000000003');
select is(tests.invite('x', 'a0000000-0000-0000-0000-00000000000a'), 'forbidden', 'cliente no invita');
select tests.login('b0000000-0000-0000-0000-000000000001');
select is(tests.invite('x', 'a0000000-0000-0000-0000-00000000000a'), 'forbidden', 'dueño de B no invita en A');

select tests.login('a0000000-0000-0000-0000-000000000001');
select is(tests.invite('i1', 'a0000000-0000-0000-0000-00000000000a'), 'ok', 'dueño invita');
select matches((select v from tests.tok where k = 'i1'), '^[A-Za-z0-9_-]{43}$', 'token de 256 bits');
reset role;
select is(
  (select count(*)::int from public.business_invites
   where token_hash = sha256(convert_to((select v from tests.tok where k = 'i1'), 'UTF8'))
     and role = 'staff'
     and expires_at = created_at + interval '24 hours'),
  1, 'se guarda el SHA-256, con 24 horas');

-- Quien ya es del local no la consume ---------------------------------------
select tests.login('a0000000-0000-0000-0000-000000000001');
select is(tests.accept('i1'), 'already_owner', 'el dueño no se degrada');
select tests.login('a0000000-0000-0000-0000-000000000002');
select is(tests.accept('i1'), 'already_staff', 'ya es empleado');
select is(tests.role_of('a0000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000001'), 'owner', 'sigue dueño');

-- Aceptación: un cliente pasa a empleado de A, y de ningún otro local -------
select tests.login('a0000000-0000-0000-0000-000000000003');
select is(tests.preview('i1'), 'ok', 'la invitación sigue vigente');
select is(
  (select name from public.staff_invite_preview((select v from tests.tok where k = 'i1'))),
  'Local A', 'muestra el local');
select is(tests.role_of('a0000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000003'), 'customer', 'mirar no cambia nada');
select is(tests.accept('i1'), 'ok', 'acepta');
select is(tests.role_of('a0000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000003'), 'staff', 'ahora es empleado');
select is((select count(*)::int from public.cards), 1, 'conserva su tarjeta');
select is(tests.role_of('b0000000-0000-0000-0000-00000000000b', 'a0000000-0000-0000-0000-000000000003'), null, 'sin rol en B');
select is_empty($$ select 1 from public.businesses where slug = 'local-b' $$, 'no ve el local B');
select is(tests.accept('i1'), 'already_staff', 'repetir no falla para quien la usó');

-- Usada ----------------------------------------------------------------------
select tests.login('c0000000-0000-0000-0000-000000000002');
select is(tests.accept('i1'), 'already_used', 'una sola vez');
select is(tests.preview('i1'), 'already_used', 'y se informa');
select is(
  (select name from public.staff_invite_preview((select v from tests.tok where k = 'i1'))),
  null, 'sin revelar el local');

-- Quitar a alguien no le permite volver con el mismo enlace ------------------
reset role;
delete from public.memberships
 where business_id = 'a0000000-0000-0000-0000-00000000000a' and user_id = 'a0000000-0000-0000-0000-000000000003';
select tests.login('a0000000-0000-0000-0000-000000000003');
select is(tests.accept('i1'), 'already_used', 'quien fue quitado no reutiliza el enlace');

-- Revocada --------------------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-000000000001');
select is(tests.invite('i2', 'a0000000-0000-0000-0000-00000000000a'), 'ok', 'otra invitación');
select is(tests.invite('i3', 'a0000000-0000-0000-0000-00000000000a'), 'ok', 'y otra');
select tests.login('c0000000-0000-0000-0000-000000000001');
select is(tests.accept('i2'), 'invalid', 'la anterior queda revocada');

-- Invitar en B no revoca la de A ---------------------------------------------
select tests.login('b0000000-0000-0000-0000-000000000001');
select is(tests.invite('b1', 'b0000000-0000-0000-0000-00000000000b'), 'ok', 'dueño de B invita');
select tests.login('c0000000-0000-0000-0000-000000000001');
select is(tests.preview('i3'), 'ok', 'la de A sigue vigente');

-- Vencida ---------------------------------------------------------------------
reset role;
update public.business_invites
   set created_at = clock_timestamp() - interval '25 hours',
       expires_at = clock_timestamp() - interval '1 hour'
 where token_hash = sha256(convert_to((select v from tests.tok where k = 'i3'), 'UTF8'));
select tests.login('c0000000-0000-0000-0000-000000000001');
select is(tests.accept('i3'), 'expired', 'vencida');
select is(tests.preview('i3'), 'expired', 'y se informa');
select is(tests.role_of('a0000000-0000-0000-0000-00000000000a', 'c0000000-0000-0000-0000-000000000001'), null, 'no da rol');

-- Quien invitó dejó de ser dueño ---------------------------------------------
reset role;
update public.memberships set role = 'staff'
 where business_id = 'b0000000-0000-0000-0000-00000000000b' and user_id = 'b0000000-0000-0000-0000-000000000001';
select tests.login('c0000000-0000-0000-0000-000000000001');
select is(tests.accept('b1'), 'invalid', 'la invitación de un ex dueño no vale');

select is(
  (select status from public.accept_staff_invite('inventado')), 'invalid', 'token inexistente');
reset role;

select * from finish();
rollback;
