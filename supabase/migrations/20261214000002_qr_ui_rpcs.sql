-- RPC que necesitan las pantallas: estado de un QR para quien lo emitió,
-- validación de canje acotada a un local y listado del equipo para el dueño.
-- Mismo patrón que la migración inicial: lógica en `private`, envoltorio en
-- `public` y `execute` solo para `authenticated`.

-- Solo quien emitió el token puede consultar su estado. No devuelve quién lo usó.
create function private.qr_token_status(p_raw_token text)
returns table (status text, seconds_left integer)
language plpgsql stable security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := (select auth.uid());
  v_token public.qr_tokens%rowtype;
begin
  if v_uid is null then
    raise exception 'Sesión requerida' using errcode = '42501';
  end if;

  select t.* into v_token
  from public.qr_tokens t
  where t.token_hash = extensions.digest(p_raw_token, 'sha256')
    and t.issued_by = v_uid;

  if v_token.id is null then
    return query select 'not_found'::text, 0;
    return;
  end if;

  return query select
    case
      when v_token.consumed_at is not null then 'consumed'
      when v_token.revoked_at is not null then 'revoked'
      when v_token.expires_at <= clock_timestamp() then 'expired'
      else 'pending'
    end,
    greatest(0, ceil(extract(epoch from v_token.expires_at - clock_timestamp())))::integer;
end;
$$;

-- El mostrador solo valida canjes de su local. Sin esto, apuntar la cámara a un
-- QR de sello desde "Validar canje" le sumaría un sello al propio empleado.
create function private.redeem_qr_token(p_business_id uuid, p_raw_token text)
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
  return query select * from private.consume_qr_token(p_raw_token);
end;
$$;

-- `profiles` solo deja ver el propio. El dueño necesita nombrar a su equipo.
-- Los clientes no se listan.
create function private.list_team(p_business_id uuid)
returns table (membership_id uuid, user_id uuid, role text, full_name text)
language sql stable security definer
set search_path = ''
as $$
  select m.id, m.user_id, m.role, p.full_name
  from public.memberships m
  left join public.profiles p on p.id = m.user_id
  where m.business_id = p_business_id
    and m.role in ('owner', 'staff')
    and private.has_role(p_business_id, array['owner'])
  order by m.role, p.full_name nulls last, m.created_at;
$$;

create function public.qr_token_status(p_raw_token text)
returns table (status text, seconds_left integer)
language sql stable security invoker
set search_path = ''
as $$
  select * from private.qr_token_status(p_raw_token);
$$;

create function public.redeem_qr_token(p_business_id uuid, p_raw_token text)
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
  select * from private.redeem_qr_token(p_business_id, p_raw_token);
$$;

create function public.list_team(p_business_id uuid)
returns table (membership_id uuid, user_id uuid, role text, full_name text)
language sql stable security invoker
set search_path = ''
as $$
  select * from private.list_team(p_business_id);
$$;

revoke execute on function
  private.qr_token_status(text),
  private.redeem_qr_token(uuid, text),
  private.list_team(uuid),
  public.qr_token_status(text),
  public.redeem_qr_token(uuid, text),
  public.list_team(uuid)
from public, anon, authenticated, service_role;

grant execute on function
  private.qr_token_status(text),
  private.redeem_qr_token(uuid, text),
  private.list_team(uuid),
  public.qr_token_status(text),
  public.redeem_qr_token(uuid, text),
  public.list_team(uuid)
to authenticated;
