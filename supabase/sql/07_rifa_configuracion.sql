-- =====================================================================
--  RUMBO · Configuración de la rifa desde rifa-equipo.html
--  ARCHIVO 7: se ejecuta después de 04_rifa.sql
--
--  Cómo usarlo:
--    Supabase → SQL Editor → "New query" → pega TODO este archivo → "Run".
--    Debe terminar con "Success. No rows returned".
--
--  No borra ni cambia tickets. Conserva los correlativos y áreas que ya
--  guardaste. Es seguro volver a ejecutarlo. Funciona aunque no hayas
--  ejecutado el archivo 6. Si algún día vuelves a ejecutar el archivo 4
--  o el 6, ejecuta después este otra vez.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. PROMOTORES DE LA RIFA
--    Se eligen entre todas las personas del panel, activas o no.
-- ---------------------------------------------------------------------
create table if not exists public.rifa_promotores (
  miembro_id uuid primary key references public.miembros(id) on delete cascade,
  area       text not null default '',
  desde      int check (desde between 1 and 999999),   -- primer número de su correlativo. Vacío: no tiene
  updated_at timestamptz not null default now()
);

-- Solo la primera vez: quedan marcados los integrantes activos que ya tienen correlativo
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'rifa_promotores' and column_name = 'promotor') then return; end if;
  alter table public.rifa_promotores add column promotor boolean not null default true;

  insert into public.rifa_promotores (miembro_id, area, desde)
  select m.id, i.area, i.desde
  from (values
    ('junior', 'General & Finanzas', 10001), ('sheyla', 'General', 20001),      ('lucerito', 'Marketing', 30001),
    ('breinner', 'Operaciones', 40001),      ('maria', 'Operaciones', 50001),   ('blanca', 'GdA', 60001),
    ('carla', 'GdA', 70001),                 ('delvick', 'Growth', 80001),      ('maritza', 'Growth', 90001),
    ('nhayelli', 'GHumana', 100001),         ('ana', 'GHumana', 110001),        ('angelina', 'General', 120001),
    ('jeharet', 'Operaciones', 130001),      ('alicia', 'GdA', 140001),         ('mishelle', 'GdA', 150001)
  ) i(clave, area, desde)
  join lateral (
    select x.id from public.miembros x
    where x.activo and split_part(public.rifa_normalizar(x.nombre), ' ', 1) = i.clave
    order by x.orden, x.nombre limit 1) m on true
  where not exists (select 1 from public.rifa_promotores r where r.miembro_id = m.id)
    and not exists (select 1 from public.rifa_promotores r where r.desde = i.desde);

  update public.rifa_promotores r set promotor = (r.desde is not null and m.activo)
  from public.miembros m where m.id = r.miembro_id;
end $$;

-- p: [{ miembro_id, promotor, area, desde, tickets }]. Solo coordinación.
-- "tickets" es opcional: números ya vendidos que también pasan al área nueva.
-- Quitar a un promotor no toca sus tickets: conservan su nombre.
create or replace function public.rifa_guardar_promotores(p jsonb) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_mal  text;
  v_rifa text;
begin
  if not coalesce(public.es_coordinador(), false) then perform public.rumbo_error('Solo coordinación puede cambiar los promotores.'); end if;
  if jsonb_typeof(p) is distinct from 'array' then perform public.rumbo_error('No hay cambios para guardar.'); end if;
  if exists (select 1 from jsonb_array_elements(p) x where coalesce(x->>'desde', '') !~ '^([1-9][0-9]{0,5})?$') then
    perform public.rumbo_error('El primer número debe estar entre 1 y 999999.');
  end if;

  lock table public.rifa_promotores in share row exclusive mode;
  insert into public.rifa_promotores as r (miembro_id, area, desde, promotor)
  select (x->>'miembro_id')::uuid, left(trim(coalesce(x->>'area', '')), 80), (nullif(x->>'desde', ''))::int,
         coalesce((x->>'promotor')::boolean,
                  (select a.promotor from public.rifa_promotores a where a.miembro_id = (x->>'miembro_id')::uuid),
                  nullif(x->>'desde', '') is not null)
  from jsonb_array_elements(p) x
  on conflict (miembro_id) do update set area = excluded.area, desde = excluded.desde, promotor = excluded.promotor, updated_at = now();

  -- Si dos promotores quedan con el mismo número, se deshace todo
  select string_agg(m.nombre, ' y ' order by m.nombre) into v_mal
  from public.rifa_promotores r join public.miembros m on m.id = r.miembro_id
  where r.desde is not null and r.promotor
  group by r.desde having count(*) > 1 limit 1;
  if v_mal is not null then perform public.rumbo_error('Tienen el mismo primer número: ' || v_mal || '.'); end if;

  select id into v_rifa from public.rifas where activa;
  update public.rifa_tickets t set area = left(trim(coalesce(x->>'area', '')), 80)
  from jsonb_array_elements(p) x
  where t.rifa_id = v_rifa and jsonb_typeof(x->'tickets') = 'array' and x->'tickets' @> to_jsonb(t.numero);
end $$;

-- ---------------------------------------------------------------------
-- 2. ÁREAS, FORMAS DE PAGO Y MENSAJE DE WHATSAPP
-- ---------------------------------------------------------------------
create table if not exists public.rifa_ajustes (
  id         int primary key default 1 check (id = 1),   -- una sola fila
  areas      text[] not null default '{}',
  pagos      text[] not null default array['YAPE', 'PLIN', 'EFECTIVO', 'BANCO'],
  mensaje    text not null default '',                    -- vacío: el mensaje de siempre
  updated_at timestamptz not null default now()
);

-- La primera lista de áreas sale de los promotores y de los tickets
insert into public.rifa_ajustes (id, areas)
select 1, coalesce(array_agg(a order by a), '{}') from (
  select distinct on (public.rifa_normalizar(area)) trim(area) as a
  from (select area, 1 as o from public.rifa_promotores where promotor
        union all select t.area, 2 from public.rifa_tickets t join public.rifas r on r.id = t.rifa_id and r.activa) u
  where public.rifa_normalizar(area) <> '' order by public.rifa_normalizar(area), o) z
on conflict (id) do nothing;

-- p: [{ antes, nombre }], la lista completa. "antes" vacío: área nueva.
-- Al renombrar, el nombre nuevo pasa también a sus promotores y tickets.
-- Dos filas con el mismo nombre se unen en una sola área.
create or replace function public.rifa_guardar_areas(p jsonb) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_rifa text;
  v_mal  text;
begin
  if not coalesce(public.es_coordinador(), false) then perform public.rumbo_error('Solo coordinación puede cambiar las áreas.'); end if;
  if jsonb_typeof(p) is distinct from 'array' or jsonb_array_length(p) > 60 then perform public.rumbo_error('La lista de áreas no es válida.'); end if;
  if exists (select 1 from jsonb_array_elements(p) x where public.rifa_normalizar(x->>'nombre') = '' or length(trim(x->>'nombre')) > 80) then
    perform public.rumbo_error('Escribe el nombre de cada área.');
  end if;
  select id into v_rifa from public.rifas where activa;
  lock table public.rifa_promotores in share row exclusive mode;

  -- Un área en uso no se puede quitar
  select string_agg(distinct trim(u.area), ', ') into v_mal
  from (select area from public.rifa_promotores where promotor
        union all select area from public.rifa_tickets where rifa_id = v_rifa) u
  where public.rifa_normalizar(u.area) <> '' and not exists (
    select 1 from jsonb_array_elements(p) x
    where public.rifa_normalizar(u.area) in (public.rifa_normalizar(x->>'antes'), public.rifa_normalizar(x->>'nombre')));
  if v_mal is not null then perform public.rumbo_error('Estas áreas todavía tienen promotores o tickets: ' || v_mal || '.'); end if;

  update public.rifa_promotores r set area = trim(x->>'nombre'), updated_at = now()
  from jsonb_array_elements(p) x
  where public.rifa_normalizar(x->>'antes') <> '' and public.rifa_normalizar(r.area) = public.rifa_normalizar(x->>'antes') and r.area <> trim(x->>'nombre');
  update public.rifa_tickets t set area = trim(x->>'nombre')
  from jsonb_array_elements(p) x
  where t.rifa_id = v_rifa and public.rifa_normalizar(x->>'antes') <> '' and public.rifa_normalizar(t.area) = public.rifa_normalizar(x->>'antes') and t.area <> trim(x->>'nombre');

  update public.rifa_ajustes set updated_at = now(), areas = (
    select coalesce(array_agg(a order by a), '{}') from (
      select distinct on (public.rifa_normalizar(x->>'nombre')) trim(x->>'nombre') as a from jsonb_array_elements(p) x
      order by public.rifa_normalizar(x->>'nombre')) z)
  where id = 1;
end $$;

-- p: { pagos: ["YAPE", ...], mensaje: "Hola {nombre}..." }
create or replace function public.rifa_guardar_ajustes(p jsonb) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_pagos text[];
  v_msj   text := trim(coalesce(p->>'mensaje', ''));
begin
  if not coalesce(public.es_coordinador(), false) then perform public.rumbo_error('Solo coordinación puede cambiar la configuración.'); end if;
  if jsonb_typeof(p->'pagos') is distinct from 'array' then perform public.rumbo_error('Escribe al menos una forma de pago.'); end if;
  select array_agg(v order by n) into v_pagos
  from (select left(trim(v), 40) as v, min(n) as n from jsonb_array_elements_text(p->'pagos') with ordinality e(v, n)
        where trim(v) <> '' group by 1) z;
  if v_pagos is null or cardinality(v_pagos) > 20 then perform public.rumbo_error('Escribe entre 1 y 20 formas de pago.'); end if;
  if length(v_msj) > 1000 then perform public.rumbo_error('El mensaje no puede pasar de 1000 letras.'); end if;
  if v_msj <> '' and position('{enlace}' in v_msj) = 0 then perform public.rumbo_error('El mensaje debe incluir {enlace}.'); end if;
  update public.rifa_ajustes set pagos = v_pagos, mensaje = v_msj, updated_at = now() where id = 1;
end $$;

-- ---------------------------------------------------------------------
-- 3. EVENTO: ahora también nombre, lema, transmisión y premios
-- p: { fecha, hora, precio, nombre, lema, canal, cuenta, canal_url,
--      premios: { "1": { nombre, detalle } }, ganadores: { "1": 25, "2": null } }
-- Lo que no viene en p se queda igual.
-- ---------------------------------------------------------------------
create or replace function public.rifa_guardar_evento(p jsonb) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  r     public.rifas%rowtype;
  v_mal text;
begin
  if not coalesce(public.es_coordinador(), false) then perform public.rumbo_error('Solo coordinación puede cambiar el evento.'); end if;
  select * into r from public.rifas where activa for update;
  if not found then perform public.rumbo_error('No hay una rifa activa.'); end if;

  select string_agg(g.value, ', ') into v_mal
  from jsonb_each_text(coalesce(p->'ganadores', '{}')) g
  where g.value is not null and not exists (
    select 1 from public.rifa_tickets t where t.rifa_id = r.id and t.numero = g.value::int and t.estado = 'pagado');
  if v_mal is not null then perform public.rumbo_error('No hay un ticket pagado con este número: ' || v_mal); end if;
  if coalesce(p->>'canal_url', 'https://') !~ '^https://\S*$' then perform public.rumbo_error('El enlace de la transmisión debe empezar con https://'); end if;

  update public.rifas set
    fecha     = coalesce((nullif(p->>'fecha', ''))::date, fecha),
    hora      = left(coalesce(p->>'hora', hora), 40),
    precio    = coalesce((nullif(p->>'precio', ''))::numeric, precio),
    nombre    = coalesce(left(nullif(trim(p->>'nombre'), ''), 60), nombre),
    lema      = coalesce(left(nullif(trim(p->>'lema'), ''), 80), lema),
    canal     = coalesce(left(nullif(trim(p->>'canal'), ''), 30), canal),
    cuenta    = coalesce(left(nullif(trim(p->>'cuenta'), ''), 60), cuenta),
    canal_url = coalesce(left(nullif(trim(p->>'canal_url'), ''), 300), canal_url),
    premios   = (select coalesce(jsonb_agg(
                   x || jsonb_strip_nulls(jsonb_build_object(
                          'nombre', left(nullif(trim(p->'premios'->(x->>'puesto')->>'nombre'), ''), 60),
                          'detalle', left(trim(p->'premios'->(x->>'puesto')->>'detalle'), 60)))
                     || case when coalesce(p->'ganadores', '{}') ? (x->>'puesto')
                          then jsonb_build_object('ganador', p->'ganadores'->(x->>'puesto')) else '{}' end
                   order by (x->>'puesto')::int), '[]')
                 from jsonb_array_elements(premios) x)
  where id = r.id;
end $$;

-- ---------------------------------------------------------------------
-- 4. QUIÉN ENTRA A LA RIFA
--    Los integrantes activos y, aunque estén inactivos en el panel, los
--    promotores de la rifa. Al desmarcarlo, un inactivo pierde el acceso.
--    Solo vale para la rifa: el panel y las asesorías siguen usando
--    mi_miembro(), que exige estar activo.
-- ---------------------------------------------------------------------
create or replace function public.rifa_mi_miembro() returns uuid
language sql stable security definer set search_path = public as $$
  select m.id from public.miembros m
  where m.user_id = auth.uid()
    and (m.activo or exists (select 1 from public.rifa_promotores r where r.miembro_id = m.id and r.promotor))
  limit 1
$$;

-- Quién soy y los nombres del equipo, sin correos ni celulares.
-- Un promotor inactivo solo recibe los nombres que hacen falta en la rifa.
create or replace function public.rifa_equipo() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'yo', jsonb_build_object('id', yo.id, 'nombre', yo.nombre, 'es_coordinador', public.es_coordinador()),
    'gente', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'nombre', m.nombre, 'activo', m.activo) order by m.nombre), '[]')
              from public.miembros m
              where yo.activo or m.id = yo.id
                 or exists (select 1 from public.rifa_promotores r where r.miembro_id = m.id and r.promotor)
                 or exists (select 1 from public.rifa_tickets t where t.creado_por = m.id)))
  from public.miembros yo where yo.id = public.rifa_mi_miembro()
$$;

-- Generar e importar (archivo 4) usan desde ahora la regla de la rifa
do $$
declare f text;
begin
  foreach f in array array['public.rifa_generar(jsonb)', 'public.rifa_importar(jsonb)'] loop
    execute replace(pg_get_functiondef(f::regprocedure), 'public.mi_miembro()', 'public.rifa_mi_miembro()');
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 5. SEGURIDAD: quien entra a la rifa lee; solo coordinación guarda la configuración
-- ---------------------------------------------------------------------
do $$
declare x text;
begin
  foreach x in array array['rifa_promotores', 'rifa_ajustes'] loop
    execute format('alter table public.%I enable row level security', x);
    execute format('revoke all on public.%I from public, anon, authenticated', x);
    execute format('grant select on public.%I to authenticated', x);
    execute format('grant all on public.%I to service_role', x);
  end loop;
  foreach x in array array['rifa_guardar_promotores', 'rifa_guardar_areas', 'rifa_guardar_ajustes', 'rifa_guardar_evento'] loop
    execute format('revoke all on function public.%I(jsonb) from public, anon', x);
    execute format('grant execute on function public.%I(jsonb) to authenticated, service_role', x);
  end loop;
end $$;
revoke all on function public.rifa_mi_miembro() from public, anon;
revoke all on function public.rifa_equipo() from public, anon;
grant execute on function public.rifa_mi_miembro() to authenticated, service_role;
grant execute on function public.rifa_equipo() to authenticated, service_role;

drop policy if exists rumbo_rpromotores_leer on public.rifa_promotores;
create policy rumbo_rpromotores_leer on public.rifa_promotores for select to authenticated using (public.rifa_mi_miembro() is not null);
drop policy if exists rumbo_rajustes_leer on public.rifa_ajustes;
create policy rumbo_rajustes_leer on public.rifa_ajustes for select to authenticated using (public.rifa_mi_miembro() is not null);
drop policy if exists rumbo_rifas_leer on public.rifas;
create policy rumbo_rifas_leer on public.rifas for select to authenticated using (public.rifa_mi_miembro() is not null);
drop policy if exists rumbo_rtickets_leer on public.rifa_tickets;
create policy rumbo_rtickets_leer on public.rifa_tickets for select to authenticated using (public.rifa_mi_miembro() is not null);
drop policy if exists rumbo_rtickets_editar on public.rifa_tickets;
create policy rumbo_rtickets_editar on public.rifa_tickets for update to authenticated
  using (public.rifa_mi_miembro() is not null) with check (public.rifa_mi_miembro() is not null);

-- Fin del archivo 7. ✔
