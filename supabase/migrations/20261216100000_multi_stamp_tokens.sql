-- QR de varios sellos: un token de sello vale entre 1 y 10 sellos (por defecto 1).
--
-- Si los sellos del QR no entran en la tarjeta, se rechaza con `exceeds_target`
-- sin consumir el token: no se suma una parte ni se pierde el resto.


-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------

alter table public.qr_tokens
  add column if not exists stamps_count integer not null default 1;

alter table public.qr_tokens drop constraint if exists qr_tokens_stamps_count_check;
alter table public.qr_tokens add constraint qr_tokens_stamps_count_check
  check (stamps_count between 1 and 10);

-- El check original de `ledger` exige delta = 1 y no tiene nombre explícito.
do $$
declare
  v_name text;
begin
  for v_name in
    select c.conname
    from pg_catalog.pg_constraint c
    where c.conrelid = 'public.ledger'::regclass
      and c.contype = 'c'
      and pg_catalog.pg_get_constraintdef(c.oid) like '%delta%'
  loop
    execute format('alter table public.ledger drop constraint %I', v_name);
  end loop;
end $$;

alter table public.ledger add constraint ledger_delta_check
  check ((type = 'stamp' and delta between 1 and 10) or (type = 'redeem' and delta < 0));


-- ---------------------------------------------------------------------------
-- Emisión
-- ---------------------------------------------------------------------------

-- Se borran las dos firmas: si quedara la anterior, la llamada sin
-- `p_stamps_count` sería ambigua.
drop function if exists public.issue_qr_token(uuid, text);
drop function if exists public.issue_qr_token(uuid, text, integer);
drop function if exists private.issue_qr_token(uuid, text);
drop function if exists private.issue_qr_token(uuid, text, integer);

create function private.issue_qr_token(
  p_business_id uuid,
  p_purpose text,
  p_stamps_count integer default 1
)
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

  if p_stamps_count is null or p_stamps_count not between 1 and 10 then
    raise exception 'La cantidad de sellos debe estar entre 1 y 10' using errcode = '22023';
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
    (business_id, token_hash, purpose, issued_by, target_card_id, stamps_count, created_at, expires_at)
  values (
    p_business_id,
    extensions.digest(v_token, 'sha256'),
    p_purpose,
    v_uid,
    v_card.id,
    -- En un canje la cantidad no aplica.
    case when p_purpose = 'stamp' then p_stamps_count else 1 end,
    v_now,
    v_now + interval '60 seconds'
  );

  return query select 'ok'::text, v_token, v_now + interval '60 seconds';
end;
$$;

create function public.issue_qr_token(
  p_business_id uuid,
  p_purpose text,
  p_stamps_count integer default 1
)
returns table (status text, token text, expires_at timestamptz)
language sql security invoker
set search_path = ''
as $$
  select * from private.issue_qr_token(p_business_id, p_purpose, p_stamps_count);
$$;


-- ---------------------------------------------------------------------------
-- Consumo
-- ---------------------------------------------------------------------------

-- Cambian las columnas devueltas, así que no alcanza con `create or replace`.
drop function if exists public.consume_qr_token(text);
drop function if exists private.consume_qr_token(text);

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
  stamps_target integer,
  stamps_added integer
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
    return query select 'rate_limited'::text, null::text, null::uuid, null::uuid, null::integer, null::integer, null::integer;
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
      elsif v_card.current_stamps + v_token.stamps_count > v_card.stamps_target then
        v_status := 'exceeds_target';
      elsif v_business.stamp_cooldown_minutes > 0 and exists (
        select 1 from public.ledger l
        where l.card_id = v_card.id
          and l.type = 'stamp'
          and l.created_at > clock_timestamp() - make_interval(mins => v_business.stamp_cooldown_minutes)
      ) then
        v_status := 'cooldown';
      end if;
      v_actor := v_token.issued_by;
      v_delta := v_token.stamps_count;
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

    return query select v_status, null::text, null::uuid, null::uuid, null::integer, null::integer, null::integer;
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
    v_card.id, v_card.current_stamps, v_card.stamps_target,
    -- Un canje no suma sellos.
    greatest(v_delta, 0);
end;
$$;

create function public.consume_qr_token(p_raw_token text)
returns table (
  status text,
  purpose text,
  business_id uuid,
  card_id uuid,
  current_stamps integer,
  stamps_target integer,
  stamps_added integer
)
language sql security invoker
set search_path = ''
as $$
  select * from private.consume_qr_token(p_raw_token);
$$;

-- El canje en mostrador reenvía el resultado del consumo y conserva sus seis
-- columnas: se nombran para que la columna nueva no lo rompa.
create or replace function private.redeem_qr_token(p_business_id uuid, p_raw_token text)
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
  v_token public.qr_tokens%rowtype;
  v_status text;
begin
  if v_uid is null then
    raise exception 'Sesión requerida' using errcode = '42501';
  end if;

  if not private.has_role(p_business_id, array['owner', 'staff']) then
    v_status := 'invalid';
  else
    select t.* into v_token
    from public.qr_tokens t
    where t.token_hash = extensions.digest(p_raw_token, 'sha256')
    for update;

    if v_token.business_id <> p_business_id then
      v_status := 'invalid';
    elsif v_token.purpose <> 'redeem' then
      v_status := 'wrong_purpose';
    end if;
  end if;

  if v_status is not null then
    insert into private.qr_attempts (user_id) values (v_uid);
    return query select v_status, null::text, null::uuid, null::uuid, null::integer, null::integer;
    return;
  end if;

  -- Un token inexistente también pasa por acá, para registrarse y limitarse.
  return query
    select c.status, c.purpose, c.business_id, c.card_id, c.current_stamps, c.stamps_target
    from private.consume_qr_token(p_raw_token) c;
end;
$$;


-- ---------------------------------------------------------------------------
-- Permisos: `drop function` los borra, así que se vuelven a fijar.
-- ---------------------------------------------------------------------------

revoke execute on function
  private.issue_qr_token(uuid, text, integer),
  private.consume_qr_token(text),
  public.issue_qr_token(uuid, text, integer),
  public.consume_qr_token(text)
from public, anon, authenticated, service_role;

grant execute on function
  private.issue_qr_token(uuid, text, integer),
  private.consume_qr_token(text),
  public.issue_qr_token(uuid, text, integer),
  public.consume_qr_token(text)
to authenticated;
