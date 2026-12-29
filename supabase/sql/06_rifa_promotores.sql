-- =====================================================================
--  RUMBO · Correlativo y área de cada promotor de la rifa
--  ARCHIVO 6: se ejecuta después de 05_rifa_eliminar.sql
--
--  Cómo usarlo:
--    Supabase → SQL Editor → "New query" → pega TODO este archivo → "Run".
--    Debe terminar con "Success. No rows returned".
--
--  Ejecutarlo no cambia tickets: solo permite guardar los cambios de la
--  pestaña Promotores de rifa-equipo.html. Es seguro volver a ejecutarlo.
-- =====================================================================

create table if not exists public.rifa_promotores (
  miembro_id uuid primary key references public.miembros(id) on delete cascade,
  area       text not null default '',
  desde      int check (desde between 1 and 999999),   -- primer número de su correlativo. Vacío: no tiene
  updated_at timestamptz not null default now()
);

alter table public.rifa_promotores enable row level security;
revoke all on public.rifa_promotores from public, anon, authenticated;
grant select on public.rifa_promotores to authenticated;
grant all on public.rifa_promotores to service_role;
drop policy if exists rumbo_rpromotores_leer on public.rifa_promotores;
create policy rumbo_rpromotores_leer on public.rifa_promotores for select to authenticated using (public.mi_miembro() is not null);

-- p: [{ miembro_id, area, desde }]. Solo coordinación. No cambia los tickets ya vendidos.
create or replace function public.rifa_guardar_promotores(p jsonb) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_mal text;
begin
  if not coalesce(public.es_coordinador(), false) then perform public.rumbo_error('Solo coordinación puede cambiar los correlativos.'); end if;
  if jsonb_typeof(p) is distinct from 'array' then perform public.rumbo_error('No hay cambios para guardar.'); end if;
  if exists (select 1 from jsonb_array_elements(p) x where coalesce(x->>'desde', '') !~ '^([1-9][0-9]{0,5})?$') then
    perform public.rumbo_error('El primer número debe estar entre 1 y 999999.');
  end if;

  lock table public.rifa_promotores in share row exclusive mode;
  insert into public.rifa_promotores (miembro_id, area, desde)
  select (x->>'miembro_id')::uuid, left(trim(coalesce(x->>'area', '')), 80), (nullif(x->>'desde', ''))::int
  from jsonb_array_elements(p) x
  on conflict (miembro_id) do update set area = excluded.area, desde = excluded.desde, updated_at = now();

  -- Si dos personas quedan con el mismo número, se deshace todo
  select string_agg(m.nombre, ' y ' order by m.nombre) into v_mal
  from public.rifa_promotores r join public.miembros m on m.id = r.miembro_id
  where r.desde is not null and m.activo
  group by r.desde having count(*) > 1 limit 1;
  if v_mal is not null then perform public.rumbo_error('Tienen el mismo primer número: ' || v_mal || '.'); end if;
end $$;

revoke all on function public.rifa_guardar_promotores(jsonb) from public, anon;
grant execute on function public.rifa_guardar_promotores(jsonb) to authenticated, service_role;

-- Fin del archivo 6. ✔
