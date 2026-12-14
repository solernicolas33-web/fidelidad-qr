-- Esquema inicial: tablas, RLS, RPC de QR y Storage.
--
-- La autorización se decide acá. El navegador nunca escribe en `cards`,
-- `ledger` ni `qr_tokens`: lo hacen las funciones del schema `private`, que no
-- está expuesto en la API. Las RPC de `public` son envoltorios sin privilegios.

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;


-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (char_length(full_name) <= 120),
  avatar_url text check (avatar_url ~ '^https?://' and char_length(avatar_url) <= 2048),
  phone text check (phone ~ '^\+?[0-9 ()-]{6,20}$'),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 2 and 60),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  logo_url text check (logo_url ~ '^https?://' and char_length(logo_url) <= 2048),
  banner_url text check (banner_url ~ '^https?://' and char_length(banner_url) <= 2048),
  primary_color text not null default '#1F2937' check (primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  stamps_required integer not null default 10 check (stamps_required between 1 and 50),
  reward_description text not null check (char_length(btrim(reward_description)) between 1 and 200),
  -- Minutos mínimos entre dos sellos de la misma tarjeta. 0 = sin límite.
  stamp_cooldown_minutes integer not null default 0
    check (stamp_cooldown_minutes between 0 and 10080),
  created_at timestamptz not null default now()
);
alter table public.businesses enable row level security;

-- Un solo rol por usuario y local. La fila `customer` es informativa: lo que
-- habilita a un cliente es su tarjeta.
create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'staff', 'customer')),
  created_at timestamptz not null default now(),
  unique (business_id, user_id)
);
alter table public.memberships enable row level security;
create index memberships_user_id_idx on public.memberships (user_id);

create table public.cards (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete restrict,
  customer_id uuid not null references auth.users (id) on delete restrict,
  -- Caché del saldo de `ledger`. Solo la actualiza private.consume_qr_token.
  current_stamps integer not null default 0,
  -- Meta del ciclo en curso: no cambia hasta el canje, aunque el local la edite.
  stamps_target integer not null check (stamps_target between 1 and 50),
  total_redeemed integer not null default 0 check (total_redeemed >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, customer_id),
  unique (id, business_id),
  check (current_stamps between 0 and stamps_target)
);
alter table public.cards enable row level security;
create index cards_customer_id_idx on public.cards (customer_id);

create table public.qr_tokens (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete restrict,
  token_hash bytea not null unique check (octet_length(token_hash) = 32),
  purpose text not null check (purpose in ('stamp', 'redeem')),
  issued_by uuid not null references auth.users (id) on delete restrict,
  target_card_id uuid,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '60 seconds',
  revoked_at timestamptz,
  consumed_at timestamptz,
  consumed_by uuid references auth.users (id) on delete restrict,
  foreign key (target_card_id, business_id) references public.cards (id, business_id) on delete restrict,
  check ((purpose = 'redeem') = (target_card_id is not null)),
  check (expires_at > created_at and expires_at <= created_at + interval '60 seconds'),
  check ((consumed_at is null) = (consumed_by is null)),
  check (consumed_at is null or revoked_at is null),
  check (consumed_by <> issued_by)
);
alter table public.qr_tokens enable row level security;
create index qr_tokens_issuer_idx on public.qr_tokens (issued_by, business_id, created_at);
create index qr_tokens_business_id_idx on public.qr_tokens (business_id);
create index qr_tokens_consumed_by_idx on public.qr_tokens (consumed_by);
-- Un solo token vigente por emisor (sello) y por tarjeta (canje).
create unique index qr_tokens_one_live_stamp on public.qr_tokens (business_id, issued_by)
  where purpose = 'stamp' and consumed_at is null and revoked_at is null;
create unique index qr_tokens_one_live_redeem on public.qr_tokens (target_card_id)
  where purpose = 'redeem' and consumed_at is null and revoked_at is null;

create table public.ledger (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete restrict,
  card_id uuid not null,
  -- Persona del local que autorizó: quien emitió el sello o validó el canje.
  actor_id uuid not null references auth.users (id) on delete restrict,
  type text not null check (type in ('stamp', 'redeem')),
  delta integer not null,
  token_id uuid not null unique references public.qr_tokens (id) on delete restrict,
  created_at timestamptz not null default now(),
  foreign key (card_id, business_id) references public.cards (id, business_id) on delete restrict,
  check ((type = 'stamp' and delta = 1) or (type = 'redeem' and delta < 0))
);
alter table public.ledger enable row level security;
create index ledger_card_idx on public.ledger (card_id, created_at desc);
create index ledger_business_idx on public.ledger (business_id, created_at desc);
create index ledger_actor_id_idx on public.ledger (actor_id);

create table public.offers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  body text not null check (char_length(btrim(body)) between 1 and 500),
  target_segment text not null default 'all'
    check (target_segment in ('all', 'in_progress', 'reward_ready')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.offers enable row level security;
create index offers_business_id_idx on public.offers (business_id, created_at desc);

-- Intentos fallidos de consumo, para limitar la frecuencia.
create table private.qr_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  attempted_at timestamptz not null default clock_timestamp()
);
alter table private.qr_attempts enable row level security;
create index qr_attempts_user_idx on private.qr_attempts (user_id, attempted_at);


-- ---------------------------------------------------------------------------
-- Historial inmutable
-- ---------------------------------------------------------------------------

create function private.reject_ledger_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'ledger es append-only' using errcode = '42501';
end;
$$;

create trigger ledger_append_only
  before update or delete or truncate on public.ledger
  for each statement execute function private.reject_ledger_change();


-- ---------------------------------------------------------------------------
-- Perfil automático
-- ---------------------------------------------------------------------------

-- raw_user_meta_data lo puede editar el usuario: solo sirve para mostrar.
-- Los valores se sanean para que un dato raro no impida el registro.
create function private.create_profile(p_user uuid, p_meta jsonb)
returns void
language sql security definer
set search_path = ''
as $$
  insert into public.profiles (id, full_name, avatar_url)
  select
    p_user,
    nullif(left(btrim(coalesce(p_meta ->> 'full_name', p_meta ->> 'name')), 120), ''),
    case
      when a.url ~ '^https?://' and char_length(a.url) <= 2048 then a.url
    end
  from (select coalesce(p_meta ->> 'avatar_url', p_meta ->> 'picture') as url) a
  on conflict (id) do nothing;
$$;

create function private.handle_new_user()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.create_profile(new.id, new.raw_user_meta_data);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Usuarios anteriores a esta migración.
select private.create_profile(u.id, u.raw_user_meta_data) from auth.users u;


-- ---------------------------------------------------------------------------
-- Funciones auxiliares de las políticas
-- ---------------------------------------------------------------------------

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

create function private.has_card(p_business uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.cards c
    where c.business_id = p_business
      and c.customer_id = (select auth.uid())
  );
$$;

create function private.owns_card(p_card uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.cards c
    where c.id = p_card
      and c.customer_id = (select auth.uid())
  );
$$;

create function private.in_offer_segment(p_business uuid, p_segment text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.cards c
    where c.business_id = p_business
      and c.customer_id = (select auth.uid())
      and case p_segment
            when 'all' then true
            when 'in_progress' then c.current_stamps < c.stamps_target
            when 'reward_ready' then c.current_stamps >= c.stamps_target
            else false
          end
  );
$$;

-- La carpeta se compara como texto: una ruta mal formada da false, no error.
create function private.owns_asset_path(p_path text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select position('/' in p_path) > 0 and exists (
    select 1 from public.memberships m
    where m.business_id::text = split_part(p_path, '/', 1)
      and m.user_id = (select auth.uid())
      and m.role = 'owner'
  );
$$;


-- ---------------------------------------------------------------------------
-- Permisos de tabla: se parte de cero y se concede lo mínimo
-- ---------------------------------------------------------------------------

revoke all on
  public.profiles, public.businesses, public.memberships, public.cards,
  public.qr_tokens, public.ledger, public.offers
from public, anon, authenticated, service_role;

revoke all on private.qr_attempts from public, anon, authenticated, service_role;

grant select on public.profiles to authenticated;
grant update (full_name, avatar_url, phone) on public.profiles to authenticated;

grant select on public.businesses to authenticated;
-- Sin `slug`: cambiarlo rompe los QR de alta impresos.
grant update (
  name, logo_url, banner_url, primary_color,
  stamps_required, reward_description, stamp_cooldown_minutes
) on public.businesses to authenticated;

grant select, delete on public.memberships to authenticated;
grant select on public.cards to authenticated;
grant select on public.ledger to authenticated;

grant select, delete on public.offers to authenticated;
grant insert (business_id, title, body, target_segment, active) on public.offers to authenticated;
grant update (title, body, target_segment, active) on public.offers to authenticated;

-- El servidor tampoco escribe saldo, historial ni tokens fuera de las RPC.
grant select, insert, update, delete on
  public.profiles, public.businesses, public.memberships, public.offers
to service_role;
grant select on public.cards, public.qr_tokens, public.ledger to service_role;


-- ---------------------------------------------------------------------------
-- Políticas RLS. `qr_tokens` y `qr_attempts` no tienen: nadie accede.
-- ---------------------------------------------------------------------------

create policy profiles_select on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

create policy profiles_update on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy businesses_select on public.businesses
  for select to authenticated
  using (private.has_role(id, array['owner', 'staff']) or private.has_card(id));

create policy businesses_update on public.businesses
  for update to authenticated
  using (private.has_role(id, array['owner']))
  with check (private.has_role(id, array['owner']));

create policy memberships_select on public.memberships
  for select to authenticated
  using (user_id = (select auth.uid()) or private.has_role(business_id, array['owner']));

create policy memberships_delete_staff on public.memberships
  for delete to authenticated
  using (role = 'staff' and private.has_role(business_id, array['owner']));

create policy cards_select on public.cards
  for select to authenticated
  using (
    customer_id = (select auth.uid())
    or private.has_role(business_id, array['owner', 'staff'])
  );

create policy ledger_select on public.ledger
  for select to authenticated
  using (
    private.has_role(business_id, array['owner', 'staff'])
    or private.owns_card(card_id)
  );

create policy offers_select on public.offers
  for select to authenticated
  using (
    private.has_role(business_id, array['owner', 'staff'])
    or (active and private.in_offer_segment(business_id, target_segment))
  );

create policy offers_insert on public.offers
  for insert to authenticated
  with check (private.has_role(business_id, array['owner']));

create policy offers_update on public.offers
  for update to authenticated
  using (private.has_role(business_id, array['owner']))
  with check (private.has_role(business_id, array['owner']));

create policy offers_delete on public.offers
  for delete to authenticated
  using (private.has_role(business_id, array['owner']));


-- ---------------------------------------------------------------------------
-- RPC: lógica privilegiada en `private`
-- ---------------------------------------------------------------------------

-- Devuelve el id de la tarjeta, creándola con 0 sellos si no existe.
-- Interna: no comprueba permisos y no se concede a ningún rol de la API.
create function private.ensure_card(p_business uuid, p_user uuid)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_card uuid;
begin
  insert into public.cards (business_id, customer_id, stamps_target)
  select b.id, p_user, b.stamps_required
  from public.businesses b
  where b.id = p_business
  on conflict (business_id, customer_id) do nothing;

  insert into public.memberships (business_id, user_id, role)
  values (p_business, p_user, 'customer')
  on conflict (business_id, user_id) do nothing;

  select c.id into strict v_card
  from public.cards c
  where c.business_id = p_business and c.customer_id = p_user;

  return v_card;
end;
$$;

create function private.join_business(p_slug text)
returns table (status text, business_id uuid, card_id uuid)
language plpgsql security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := (select auth.uid());
  v_business uuid;
begin
  if v_uid is null then
    raise exception 'Sesión requerida' using errcode = '42501';
  end if;

  select b.id into v_business from public.businesses b where b.slug = p_slug;
  if v_business is null then
    return query select 'not_found'::text, null::uuid, null::uuid;
    return;
  end if;

  return query select 'ok'::text, v_business, private.ensure_card(v_business, v_uid);
end;
$$;

create function private.issue_qr_token(p_business_id uuid, p_purpose text)
returns table (status text, token text, expires_at timestamptz)
language plpgsql security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := (select auth.uid());
  v_card public.cards%rowtype;
  v_now timestamptz;
  v_token text;
begin
  if v_uid is null then
    raise exception 'Sesión requerida' using errcode = '42501';
  end if;

  if p_purpose = 'stamp' then
    if not private.has_role(p_business_id, array['owner', 'staff']) then
      return query select 'forbidden'::text, null::text, null::timestamptz;
      return;
    end if;
  elsif p_purpose = 'redeem' then
    if not private.has_card(p_business_id) then
      return query select 'forbidden'::text, null::text, null::timestamptz;
      return;
    end if;
  else
    return query select 'invalid_purpose'::text, null::text, null::timestamptz;
    return;
  end if;

  -- Serializa las emisiones de una misma persona en un mismo local.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_uid::text || ':' || p_business_id::text, 0)
  );
  v_now := clock_timestamp();

  if (
    select count(*) from public.qr_tokens t
    where t.issued_by = v_uid
      and t.business_id = p_business_id
      and t.created_at > v_now - interval '1 minute'
  ) >= 10 then
    return query select 'rate_limited'::text, null::text, null::timestamptz;
    return;
  end if;

  -- Emitir otro invalida el anterior. Si se está consumiendo, espera acá.
  update public.qr_tokens t
     set revoked_at = v_now
   where t.issued_by = v_uid
     and t.business_id = p_business_id
     and t.purpose = p_purpose
     and t.consumed_at is null
     and t.revoked_at is null;

  if p_purpose = 'redeem' then
    -- Después de revocar, para leer el saldo ya actualizado por un canje previo.
    select c.* into strict v_card
    from public.cards c
    where c.business_id = p_business_id and c.customer_id = v_uid;

    if v_card.current_stamps < v_card.stamps_target then
      return query select 'not_enough_stamps'::text, null::text, null::timestamptz;
      return;
    end if;
  end if;

  -- 256 bits en base64url, sin relleno (43 caracteres).
  v_token := translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/=', '-_');
  v_now := clock_timestamp();

  insert into public.qr_tokens
    (business_id, token_hash, purpose, issued_by, target_card_id, created_at, expires_at)
  values (
    p_business_id,
    extensions.digest(v_token, 'sha256'),
    p_purpose,
    v_uid,
    v_card.id,
    v_now,
    v_now + interval '60 seconds'
  );

  return query select 'ok'::text, v_token, v_now + interval '60 seconds';
end;
$$;

-- Los rechazos devuelven un estado y no una excepción: una excepción revertiría
-- el registro del intento fallido.
-- Orden de bloqueo: siempre token y después tarjeta.
create function private.consume_qr_token(p_raw_token text)
returns table (
  status text,
  purpose text,
  business_id uuid,
  card_id uuid,
  current_stamps integer,
  stamps_target integer
)
language plpgsql security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := (select auth.uid());
  v_status text;
  v_token public.qr_tokens%rowtype;
  v_card public.cards%rowtype;
  v_card_id uuid;
  v_business public.businesses%rowtype;
  v_actor uuid;
  v_delta integer;
begin
  if v_uid is null then
    raise exception 'Sesión requerida' using errcode = '42501';
  end if;

  if (
    select count(*) from private.qr_attempts a
    where a.user_id = v_uid
      and a.attempted_at > clock_timestamp() - interval '1 minute'
  ) >= 10 then
    return query select 'rate_limited'::text, null::text, null::uuid, null::uuid, null::integer, null::integer;
    return;
  end if;

  -- El bloqueo hace que un segundo escaneo simultáneo espere y vea el token usado.
  select t.* into v_token
  from public.qr_tokens t
  where t.token_hash = extensions.digest(p_raw_token, 'sha256')
  for update;

  if v_token.id is null or v_token.revoked_at is not null then
    v_status := 'invalid';
  -- Autorización antes de informar el estado: a un ajeno no se le revela nada.
  elsif v_token.purpose = 'redeem'
    and not private.has_role(v_token.business_id, array['owner', 'staff']) then
    v_status := 'invalid';
  -- Quien emitió el sello tiene que seguir siendo parte del local.
  elsif v_token.purpose = 'stamp' and not exists (
    select 1 from public.memberships m
    where m.business_id = v_token.business_id
      and m.user_id = v_token.issued_by
      and m.role in ('owner', 'staff')
  ) then
    v_status := 'invalid';
  elsif v_token.issued_by = v_uid then
    v_status := 'self_issued';
  elsif v_token.consumed_at is not null then
    v_status := 'already_used';
  -- clock_timestamp(): now() no avanza mientras se espera el bloqueo.
  elsif v_token.expires_at <= clock_timestamp() then
    v_status := 'expired';
  end if;

  if v_status is null then
    select b.* into strict v_business
    from public.businesses b where b.id = v_token.business_id;

    if v_token.purpose = 'stamp' then
      -- La tarjeta es la de quien escanea; no la elige el navegador.
      -- En dos sentencias: una tarjeta recién creada no es visible para la
      -- misma consulta que la crea.
      v_card_id := private.ensure_card(v_token.business_id, v_uid);
      select c.* into strict v_card
      from public.cards c
      where c.id = v_card_id
      for update;

      if v_card.current_stamps >= v_card.stamps_target then
        v_status := 'card_full';
      elsif v_business.stamp_cooldown_minutes > 0 and exists (
        select 1 from public.ledger l
        where l.card_id = v_card.id
          and l.type = 'stamp'
          and l.created_at > clock_timestamp() - make_interval(mins => v_business.stamp_cooldown_minutes)
      ) then
        v_status := 'cooldown';
      end if;
      v_actor := v_token.issued_by;
      v_delta := 1;
    else
      select c.* into strict v_card
      from public.cards c
      where c.id = v_token.target_card_id
      for update;

      if v_card.customer_id = v_uid then
        v_status := 'self_issued';
      elsif v_card.current_stamps < v_card.stamps_target then
        v_status := 'not_enough_stamps';
      end if;
      v_actor := v_uid;
      v_delta := -v_card.stamps_target;
    end if;
  end if;

  if v_status is not null then
    delete from private.qr_attempts a
    where a.user_id = v_uid and a.attempted_at < clock_timestamp() - interval '1 hour';
    insert into private.qr_attempts (user_id) values (v_uid);

    return query select v_status, null::text, null::uuid, null::uuid, null::integer, null::integer;
    return;
  end if;

  update public.qr_tokens t
     set consumed_at = clock_timestamp(), consumed_by = v_uid
   where t.id = v_token.id
     and t.consumed_at is null
     and t.revoked_at is null;
  if not found then
    raise exception 'El token cambió durante el consumo';
  end if;

  insert into public.ledger (business_id, card_id, actor_id, type, delta, token_id, created_at)
  values (
    v_token.business_id, v_card.id, v_actor, v_token.purpose, v_delta, v_token.id, clock_timestamp()
  );

  update public.cards c
     set current_stamps = c.current_stamps + v_delta,
         total_redeemed = c.total_redeemed + case when v_token.purpose = 'redeem' then 1 else 0 end,
         -- Al canjear empieza un ciclo nuevo, con la meta actual del local.
         stamps_target = case
           when v_token.purpose = 'redeem' then v_business.stamps_required
           else c.stamps_target
         end,
         updated_at = clock_timestamp()
   where c.id = v_card.id
  returning c.* into v_card;

  return query select
    'ok'::text, v_token.purpose, v_token.business_id,
    v_card.id, v_card.current_stamps, v_card.stamps_target;
end;
$$;


-- ---------------------------------------------------------------------------
-- RPC públicas: envoltorios sin privilegios
-- ---------------------------------------------------------------------------

create function public.join_business(p_slug text)
returns table (status text, business_id uuid, card_id uuid)
language sql security invoker
set search_path = ''
as $$
  select * from private.join_business(p_slug);
$$;

create function public.issue_qr_token(p_business_id uuid, p_purpose text)
returns table (status text, token text, expires_at timestamptz)
language sql security invoker
set search_path = ''
as $$
  select * from private.issue_qr_token(p_business_id, p_purpose);
$$;

create function public.consume_qr_token(p_raw_token text)
returns table (
  status text,
  purpose text,
  business_id uuid,
  card_id uuid,
  current_stamps integer,
  stamps_target integer
)
language sql security invoker
set search_path = ''
as $$
  select * from private.consume_qr_token(p_raw_token);
$$;


-- ---------------------------------------------------------------------------
-- Permisos de funciones
-- ---------------------------------------------------------------------------

revoke execute on all functions in schema private from public, anon, authenticated, service_role;
revoke execute on function
  public.join_business(text),
  public.issue_qr_token(uuid, text),
  public.consume_qr_token(text)
from public, anon, authenticated, service_role;

grant execute on function
  private.has_role(uuid, text[]),
  private.has_card(uuid),
  private.owns_card(uuid),
  private.in_offer_segment(uuid, text),
  private.owns_asset_path(text),
  private.join_business(text),
  private.issue_qr_token(uuid, text),
  private.consume_qr_token(text),
  public.join_business(text),
  public.issue_qr_token(uuid, text),
  public.consume_qr_token(text)
to authenticated;


-- ---------------------------------------------------------------------------
-- Storage: {business_id}/logo..., {business_id}/banner...
-- ---------------------------------------------------------------------------

-- Bucket público: cualquiera ve una imagen por su URL. No hay política de
-- lectura para `anon` a propósito, porque permitiría listar todos los archivos.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'store-assets', 'store-assets', true, 2097152,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Storage necesita `select` para reemplazar y borrar.
create policy store_assets_owner_select on storage.objects
  for select to authenticated
  using (bucket_id = 'store-assets' and private.owns_asset_path(name));

create policy store_assets_owner_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'store-assets' and private.owns_asset_path(name));

create policy store_assets_owner_update on storage.objects
  for update to authenticated
  using (bucket_id = 'store-assets' and private.owns_asset_path(name))
  with check (bucket_id = 'store-assets' and private.owns_asset_path(name));

create policy store_assets_owner_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'store-assets' and private.owns_asset_path(name));
