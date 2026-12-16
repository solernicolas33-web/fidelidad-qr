-- Alta de locales desde la app e invitación de empleados.
-- Mismo patrón que las migraciones anteriores: lógica en `private`, envoltorio en
-- `public` y `execute` solo para `authenticated`. Los rechazos devuelven un
-- estado, no una excepción.


-- ---------------------------------------------------------------------------
-- Invitaciones: nadie las lee ni escribe directo, solo las RPC.
-- ---------------------------------------------------------------------------

create table public.business_invites (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  token_hash bytea not null unique check (octet_length(token_hash) = 32),
  role text not null default 'staff' check (role = 'staff'),
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  revoked_at timestamptz,
  used_at timestamptz,
  used_by uuid references auth.users (id) on delete cascade,
  check (expires_at > created_at and expires_at <= created_at + interval '24 hours'),
  check ((used_at is null) = (used_by is null)),
  check (used_at is null or revoked_at is null)
);
alter table public.business_invites enable row level security;
create index business_invites_business_idx on public.business_invites (business_id);
create index business_invites_created_by_idx on public.business_invites (created_by);
create index business_invites_used_by_idx on public.business_invites (used_by);
-- Una sola invitación vigente por local.
create unique index business_invites_one_live on public.business_invites (business_id)
  where used_at is null and revoked_at is null;

revoke all on public.business_invites from public, anon, authenticated, service_role;
grant select on public.business_invites to service_role;


-- ---------------------------------------------------------------------------
-- Alta de local
-- ---------------------------------------------------------------------------

create function private.create_business(
  p_name text,
  p_slug text,
  p_primary_color text,
  p_stamps_required integer,
  p_reward_description text
)
returns table (status text, business_id uuid, slug text)
language plpgsql security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := (select auth.uid());
  v_name text := btrim(p_name);
  v_reward text := btrim(p_reward_description);
  v_business uuid;
begin
  if v_uid is null then
    raise exception 'Sesión requerida' using errcode = '42501';
  end if;

  -- coalesce: un parámetro nulo también es entrada inválida.
  if not coalesce(
    char_length(v_name) between 1 and 80
    and p_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    and char_length(p_slug) between 2 and 60
    and p_primary_color ~ '^#[0-9A-Fa-f]{6}$'
    and p_stamps_required between 1 and 50
    and char_length(v_reward) between 1 and 200,
    false
  ) then
    return query select 'invalid_input'::text, null::uuid, null::text;
    return;
  end if;

  -- La restricción única decide, también entre dos altas simultáneas.
  insert into public.businesses as b
    (name, slug, primary_color, stamps_required, reward_description)
  values (v_name, p_slug, p_primary_color, p_stamps_required, v_reward)
  on conflict (slug) do nothing
  returning b.id into v_business;

  if v_business is null then
    return query select 'slug_taken'::text, null::uuid, null::text;
    return;
  end if;

  insert into public.memberships (business_id, user_id, role)
  values (v_business, v_uid, 'owner');

  return query select 'ok'::text, v_business, p_slug;
end;
$$;


-- ---------------------------------------------------------------------------
-- Invitaciones
-- ---------------------------------------------------------------------------

create function private.create_staff_invite(p_business_id uuid)
returns table (status text, token text, expires_at timestamptz)
language plpgsql security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := (select auth.uid());
  v_now timestamptz;
  v_token text;
begin
  if v_uid is null then
    raise exception 'Sesión requerida' using errcode = '42501';
  end if;

  if not private.has_role(p_business_id, array['owner']) then
    return query select 'forbidden'::text, null::text, null::timestamptz;
    return;
  end if;

  -- Serializa las emisiones de un local.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('staff_invite:' || p_business_id::text, 0)
  );

  -- Generar otra invalida la anterior. Si se está aceptando, espera acá.
  update public.business_invites i
     set revoked_at = clock_timestamp()
   where i.business_id = p_business_id
     and i.used_at is null
     and i.revoked_at is null;

  -- 256 bits en base64url, sin relleno (43 caracteres).
  v_token := translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/=', '-_');
  v_now := clock_timestamp();

  insert into public.business_invites
    (business_id, token_hash, created_by, created_at, expires_at)
  values (
    p_business_id,
    extensions.digest(v_token, 'sha256'),
    v_uid,
    v_now,
    v_now + interval '24 hours'
  );

  return query select 'ok'::text, v_token, v_now + interval '24 hours';
end;
$$;

-- Lo que ve quien abre el enlace, antes de aceptar. No modifica nada. Solo quien
-- tiene el token conoce el nombre y la marca, y solo si todavía puede usarlo (o
-- ya es parte del equipo).
create function private.staff_invite_preview(p_raw_token text)
returns table (
  status text,
  business_id uuid,
  slug text,
  name text,
  logo_url text,
  primary_color text
)
language plpgsql stable security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := (select auth.uid());
  v_invite public.business_invites%rowtype;
  v_role text;
  v_status text;
begin
  if v_uid is null then
    raise exception 'Sesión requerida' using errcode = '42501';
  end if;

  select i.* into v_invite
  from public.business_invites i
  where i.token_hash = extensions.digest(p_raw_token, 'sha256');

  select m.role into v_role
  from public.memberships m
  where m.business_id = v_invite.business_id and m.user_id = v_uid;

  if v_invite.id is null or v_invite.revoked_at is not null then
    v_status := 'invalid';
  elsif v_invite.used_at is not null then
    v_status := case
      when v_invite.used_by = v_uid and v_role = 'staff' then 'already_staff'
      else 'already_used'
    end;
  elsif v_invite.expires_at <= clock_timestamp() then
    v_status := 'expired';
  elsif not exists (
    select 1 from public.memberships m
    where m.business_id = v_invite.business_id
      and m.user_id = v_invite.created_by
      and m.role = 'owner'
  ) then
    v_status := 'invalid';
  elsif v_role = 'owner' then
    v_status := 'already_owner';
  elsif v_role = 'staff' then
    v_status := 'already_staff';
  else
    v_status := 'ok';
  end if;

  if v_status not in ('ok', 'already_owner', 'already_staff') then
    return query select v_status, null::uuid, null::text, null::text, null::text, null::text;
    return;
  end if;

  return query
    select v_status, b.id, b.slug, b.name, b.logo_url, b.primary_color
    from public.businesses b
    where b.id = v_invite.business_id;
end;
$$;

-- Un dueño o empleado del local que abre el enlace no lo consume.
create function private.accept_staff_invite(p_raw_token text)
returns table (status text, business_id uuid, slug text)
language plpgsql security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := (select auth.uid());
  v_invite public.business_invites%rowtype;
  v_role text;
  v_status text;
begin
  if v_uid is null then
    raise exception 'Sesión requerida' using errcode = '42501';
  end if;

  -- El bloqueo hace que una segunda aceptación espere y vea la invitación usada.
  select i.* into v_invite
  from public.business_invites i
  where i.token_hash = extensions.digest(p_raw_token, 'sha256')
  for update;

  select m.role into v_role
  from public.memberships m
  where m.business_id = v_invite.business_id and m.user_id = v_uid;

  if v_invite.id is null or v_invite.revoked_at is not null then
    v_status := 'invalid';
  elsif v_invite.used_at is not null then
    v_status := case
      when v_invite.used_by = v_uid and v_role = 'staff' then 'already_staff'
      else 'already_used'
    end;
  -- clock_timestamp(): now() no avanza mientras se espera el bloqueo.
  elsif v_invite.expires_at <= clock_timestamp() then
    v_status := 'expired';
  -- Quien invitó tiene que seguir siendo dueño del local.
  elsif not exists (
    select 1 from public.memberships m
    where m.business_id = v_invite.business_id
      and m.user_id = v_invite.created_by
      and m.role = 'owner'
  ) then
    v_status := 'invalid';
  elsif v_role = 'owner' then
    v_status := 'already_owner';
  elsif v_role = 'staff' then
    v_status := 'already_staff';
  end if;

  if v_status is null then
    -- Un cliente pasa a empleado y conserva su tarjeta. Nunca baja a un dueño.
    insert into public.memberships as m (business_id, user_id, role)
    values (v_invite.business_id, v_uid, 'staff')
    on conflict (business_id, user_id) do update
      set role = 'staff'
      where m.role = 'customer';

    if found then
      v_status := 'ok';
      update public.business_invites i
         set used_at = clock_timestamp(), used_by = v_uid
       where i.id = v_invite.id;
    else
      -- El rol cambió mientras tanto.
      v_status := 'already_staff';
    end if;
  end if;

  if v_status not in ('ok', 'already_owner', 'already_staff') then
    return query select v_status, null::uuid, null::text;
    return;
  end if;

  return query
    select v_status, b.id, b.slug
    from public.businesses b
    where b.id = v_invite.business_id;
end;
$$;


-- ---------------------------------------------------------------------------
-- RPC públicas: envoltorios sin privilegios
-- ---------------------------------------------------------------------------

create function public.create_business(
  p_name text,
  p_slug text,
  p_primary_color text,
  p_stamps_required integer,
  p_reward_description text
)
returns table (status text, business_id uuid, slug text)
language sql security invoker
set search_path = ''
as $$
  select * from private.create_business(
    p_name, p_slug, p_primary_color, p_stamps_required, p_reward_description
  );
$$;

create function public.create_staff_invite(p_business_id uuid)
returns table (status text, token text, expires_at timestamptz)
language sql security invoker
set search_path = ''
as $$
  select * from private.create_staff_invite(p_business_id);
$$;

create function public.staff_invite_preview(p_raw_token text)
returns table (
  status text,
  business_id uuid,
  slug text,
  name text,
  logo_url text,
  primary_color text
)
language sql stable security invoker
set search_path = ''
as $$
  select * from private.staff_invite_preview(p_raw_token);
$$;

create function public.accept_staff_invite(p_raw_token text)
returns table (status text, business_id uuid, slug text)
language sql security invoker
set search_path = ''
as $$
  select * from private.accept_staff_invite(p_raw_token);
$$;


-- ---------------------------------------------------------------------------
-- Permisos de funciones
-- ---------------------------------------------------------------------------

revoke execute on function
  private.create_business(text, text, text, integer, text),
  private.create_staff_invite(uuid),
  private.staff_invite_preview(text),
  private.accept_staff_invite(text),
  public.create_business(text, text, text, integer, text),
  public.create_staff_invite(uuid),
  public.staff_invite_preview(text),
  public.accept_staff_invite(text)
from public, anon, authenticated, service_role;

grant execute on function
  private.create_business(text, text, text, integer, text),
  private.create_staff_invite(uuid),
  private.staff_invite_preview(text),
  private.accept_staff_invite(text),
  public.create_business(text, text, text, integer, text),
  public.create_staff_invite(uuid),
  public.staff_invite_preview(text),
  public.accept_staff_invite(text)
to authenticated;
