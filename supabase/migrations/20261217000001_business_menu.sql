-- Carta / menú del local: archivo (imagen o PDF) y/o ítems rápidos.
-- Idempotente: se puede aplicar más de una vez.

-- ---------------------------------------------------------------------------
-- Validación de los ítems: lista de { name, price?, description? }.
-- Una CHECK no admite subconsultas, así que vive en una función inmutable.
-- ---------------------------------------------------------------------------

create or replace function private.valid_menu_items(p_items jsonb)
returns boolean
language sql immutable
set search_path = ''
as $$
  select case
    when p_items is null or jsonb_typeof(p_items) <> 'array' then false
    when jsonb_array_length(p_items) > 40 then false
    else not exists (
      select 1 from jsonb_array_elements(p_items) as item
      where jsonb_typeof(item) <> 'object'
         or jsonb_typeof(item -> 'name') is distinct from 'string'
         or char_length(btrim(item ->> 'name')) not between 1 and 80
         or (item ? 'price' and (
               jsonb_typeof(item -> 'price') <> 'string'
               or char_length(item ->> 'price') > 20))
         or (item ? 'description' and (
               jsonb_typeof(item -> 'description') <> 'string'
               or char_length(item ->> 'description') > 200))
    )
  end;
$$;

revoke execute on function private.valid_menu_items(jsonb) from public, anon;
grant execute on function private.valid_menu_items(jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Columnas
-- ---------------------------------------------------------------------------

alter table public.businesses
  add column if not exists menu_image_url text,
  add column if not exists menu_items jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.businesses'::regclass and conname = 'businesses_menu_image_url_check'
  ) then
    alter table public.businesses add constraint businesses_menu_image_url_check
      check (menu_image_url ~ '^https?://' and char_length(menu_image_url) <= 2048);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.businesses'::regclass and conname = 'businesses_menu_items_check'
  ) then
    alter table public.businesses add constraint businesses_menu_items_check
      check (private.valid_menu_items(menu_items));
  end if;
end $$;

-- Mismo criterio que `logo_url`: solo el dueño las edita (política de UPDATE
-- existente) y `anon` no ve nada. Los clientes las leen con su tarjeta.
grant update (menu_image_url, menu_items) on public.businesses to authenticated;

-- ---------------------------------------------------------------------------
-- Storage: la carta va en el bucket `store-assets`, carpeta `{business_id}/`
-- con nombre `menu-...`. Las políticas del dueño (`owns_asset_path`) ya cubren
-- subir, reemplazar y borrar; solo falta aceptar PDF.
-- ---------------------------------------------------------------------------

update storage.buckets
set allowed_mime_types = (
  select array_agg(distinct mime order by mime)
  from unnest(coalesce(allowed_mime_types, '{}') || array['application/pdf']) as mime
)
where id = 'store-assets';
