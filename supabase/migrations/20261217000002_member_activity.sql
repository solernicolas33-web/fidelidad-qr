-- Historial de actividad por miembro del equipo (solo lectura para el dueño).
-- Idempotente: se puede aplicar más de una vez.
--
-- RLS ya deja leer `ledger` al personal del local (`ledger_select`), así que no
-- se toca ninguna política ni permiso de tabla. Se agrega:
--   1. Un índice para listar los movimientos de una persona en su local.
--   2. Un resumen con el "hoy" calculado por la base en hora de Buenos Aires.

create index if not exists ledger_business_actor_idx
  on public.ledger (business_id, actor_id, created_at desc);

-- Solo el dueño. `security invoker`: corre con RLS del usuario que llama.
-- Los sellos suman `delta` (un QR puede dar de 1 a 10); los canjes se cuentan.
create or replace function public.member_activity_summary(p_business_id uuid, p_user_id uuid)
returns table (
  stamps_today bigint,
  redeems_today bigint,
  stamps_total bigint,
  redeems_total bigint
)
language sql stable security invoker
set search_path = ''
as $$
  with bounds as (
    select (date_trunc('day', now() at time zone 'America/Argentina/Buenos_Aires')
            at time zone 'America/Argentina/Buenos_Aires') as day_start
  )
  select
    coalesce(sum(l.delta) filter (where l.type = 'stamp' and l.created_at >= b.day_start), 0),
    coalesce(count(*) filter (where l.type = 'redeem' and l.created_at >= b.day_start), 0),
    coalesce(sum(l.delta) filter (where l.type = 'stamp'), 0),
    coalesce(count(*) filter (where l.type = 'redeem'), 0)
  from bounds b
  left join public.ledger l
    on l.business_id = p_business_id
   and l.actor_id = p_user_id
   and private.has_role(p_business_id, array['owner']);
$$;

revoke execute on function public.member_activity_summary(uuid, uuid) from public, anon;
grant execute on function public.member_activity_summary(uuid, uuid) to authenticated;
