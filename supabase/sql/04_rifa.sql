-- =====================================================================
--  RUMBO · Tickets virtuales de la rifa
--  ARCHIVO 4: se ejecuta después de 01_estructura.sql
--
--  Cómo usarlo:
--    Supabase → SQL Editor → "New query" → pega TODO este archivo → "Run".
--    Debe terminar con "Success. No rows returned".
--
--  Es seguro volver a ejecutarlo: no borra tickets ni cambia el evento.
--  Usa los mismos usuarios del panel (tabla miembros).
-- =====================================================================

set search_path = public, extensions;

-- ---------------------------------------------------------------------
-- 1. TABLAS
-- ---------------------------------------------------------------------

-- Cada rifa es una fila. Solo una puede estar activa: es la que muestra la web.
create table if not exists public.rifas (
  id          text primary key check (id ~ '^[a-z0-9-]+$'),
  nombre      text not null,
  lema        text not null,
  fecha       date not null,
  hora        text not null default '',
  canal       text not null default 'Instagram',
  cuenta      text not null default '@rumbo.ong',
  canal_url   text not null default 'https://www.instagram.com/rumbo.ong/',
  precio      numeric(8,2) not null default 5 check (precio >= 0),
  -- [{ "puesto": 1, "nombre": "...", "detalle": "...", "imagen": "...", "ganador": null }]
  premios     jsonb not null default '[]',
  numero_inicial int not null default 200001 check (numero_inicial between 1 and 999999),
  activa      boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index if not exists rifas_una_activa on public.rifas (activa) where activa;

create table if not exists public.rifa_tickets (
  rifa_id     text not null references public.rifas(id),
  numero      int  not null check (numero between 1 and 999999),
  codigo      text unique not null,          -- secreto del QR de este ticket (empieza con T)
  compra      text not null,                 -- secreto del enlace de toda la compra (empieza con C)
  nombres     text not null,
  apellidos   text not null,
  whatsapp    text not null default '',      -- columna NRO CEL
  red_social  text not null default '',      -- columna INSTAGRAM/FACEBOOK
  promotor    text not null default '',
  area        text not null default '',
  fecha_venta date not null default (now() at time zone 'America/Lima')::date,
  estado      text not null default 'pagado' check (estado in ('pagado', 'pendiente', 'anulado')),
  metodo_pago text not null default '',      -- columna TRANSFERENCIA
  creado_por  uuid references public.miembros(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (rifa_id, numero)
);
-- Por si ejecutaste una versión anterior de este archivo
alter table public.rifas add column if not exists numero_inicial int not null default 200001;
alter table public.rifa_tickets
  add column if not exists red_social  text not null default '',
  add column if not exists promotor    text not null default '',
  add column if not exists area        text not null default '',
  add column if not exists fecha_venta date not null default (now() at time zone 'America/Lima')::date;
create index if not exists rifa_tickets_compra_idx on public.rifa_tickets (compra);

do $$
declare t text;
begin
  foreach t in array array['rifas', 'rifa_tickets'] loop
    execute format('drop trigger if exists %I_updated on public.%I', t, t);
    execute format('create trigger %I_updated before update on public.%I for each row execute function public.tocar_updated_at()', t, t);
  end loop;
end $$;

-- Rifa actual. Luego la fecha, la hora, el aporte y los ganadores se cambian desde la web.
insert into public.rifas (id, nombre, lema, fecha, precio, premios, activa)
select 'solidaria-2026', 'Rifa solidaria 2026', 'Este boleto puede cambiar un rumbo', '2026-12-31', 5,
  '[{"puesto":1,"nombre":"Vaso Fluye Cup Pro","detalle":"590 ml","imagen":"assets/rifa/premio-1.png","ganador":null},
    {"puesto":2,"nombre":"Power Bank Xiaomi","detalle":"20000 mAh","imagen":"assets/rifa/premio-2.png","ganador":null},
    {"puesto":3,"nombre":"Audífonos HONOR","detalle":"Choice Earbuds X7 Lite","imagen":"assets/rifa/premio-3.png","ganador":null}]'::jsonb,
  not exists (select 1 from public.rifas where activa)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- 2. FUNCIONES DE APOYO
-- ---------------------------------------------------------------------

-- "  José  PÉREZ " → "jose perez"
create or replace function public.rifa_normalizar(t text) returns text
language sql immutable as $$
  select trim(regexp_replace(
    translate(lower(coalesce(t, '')), 'áàäâãéèëêíìïîóòöôõúùüûñç', 'aaaaaeeeeiiiiooooouuuunc'),
    '[^a-z0-9]+', ' ', 'g'))
$$;

-- ¿Todas las palabras de p_busca (mínimo una de 2 letras) están completas en p_texto?
create or replace function public.rifa_coincide(p_busca text, p_texto text) returns boolean
language sql immutable as $$
  select length(public.rifa_normalizar(p_busca)) >= 2
     and string_to_array(public.rifa_normalizar(p_busca), ' ')
         <@ string_to_array(public.rifa_normalizar(p_texto), ' ')
$$;

-- "María Elena", "García Quispe" → "María G. Q."
create or replace function public.rifa_nombre_corto(p_nombres text, p_apellidos text) returns text
language sql immutable as $$
  select split_part(trim(p_nombres), ' ', 1) || coalesce((
    select string_agg(' ' || upper(left(x, 1)) || '.', '' order by n)
    from regexp_split_to_table(trim(p_apellidos), '\s+') with ordinality as a(x, n) where x <> ''), '')
$$;

-- ---------------------------------------------------------------------
-- 3. LO QUE PUEDE VER EL PÚBLICO
--    Por número o por nombre: solo el nombre corto.
--    Con el QR o el enlace secreto: el nombre completo.
--    El WhatsApp del comprador no sale nunca.
-- ---------------------------------------------------------------------

create or replace function public.rifa_publica() returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select to_jsonb(r) - 'activa' - 'numero_inicial' - 'created_at' - 'updated_at' || jsonb_build_object('premios', (
    select coalesce(jsonb_agg(p || jsonb_build_object('ganador_nombre', (
        select public.rifa_nombre_corto(t.nombres, t.apellidos) from public.rifa_tickets t
        where t.rifa_id = r.id and t.numero = (p->>'ganador')::int)) order by (p->>'puesto')::int), '[]')
    from jsonb_array_elements(r.premios) p))
  from public.rifas r where r.activa
$$;

create or replace function public.rifa_buscar_numero(p_numero int) returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select coalesce(jsonb_agg(jsonb_build_object('numero', t.numero, 'estado', t.estado,
    'nombre', public.rifa_nombre_corto(t.nombres, t.apellidos))), '[]')
  from public.rifa_tickets t join public.rifas r on r.id = t.rifa_id and r.activa
  where t.numero = p_numero
$$;

create or replace function public.rifa_buscar_nombre(p_nombres text, p_apellidos text) returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select coalesce(jsonb_agg(jsonb_build_object('numero', x.numero, 'estado', x.estado,
    'nombre', public.rifa_nombre_corto(x.nombres, x.apellidos)) order by x.numero), '[]')
  from (
    select t.* from public.rifa_tickets t join public.rifas r on r.id = t.rifa_id and r.activa
    where t.estado <> 'anulado'
      and public.rifa_coincide(p_nombres, t.nombres) and public.rifa_coincide(p_apellidos, t.apellidos)
    order by t.numero limit 200) x
$$;

create or replace function public.rifa_ver_codigo(p_codigo text) returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select coalesce(jsonb_agg(jsonb_build_object('numero', t.numero, 'estado', t.estado, 'codigo', t.codigo,
    'nombre', t.nombres || ' ' || t.apellidos) order by t.numero), '[]')
  from public.rifa_tickets t join public.rifas r on r.id = t.rifa_id and r.activa
  where (t.codigo = upper(trim(p_codigo))) or (t.compra = upper(trim(p_codigo)) and t.estado <> 'anulado')
$$;

-- ---------------------------------------------------------------------
-- 4. LO QUE HACE EL EQUIPO (con su sesión del panel)
-- ---------------------------------------------------------------------

-- p: { nombres, apellidos, whatsapp, red_social, promotor, area, fecha_venta, cantidad, estado, metodo_pago, desde }
-- Sin "desde" usa los números que siguen al último. Con "desde" usa ese número y los siguientes.
create or replace function public.rifa_generar(p jsonb) returns setof public.rifa_tickets
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_yo      uuid := public.mi_miembro();
  v_rifa    text;
  v_inicial int;
  v_nom     text := regexp_replace(trim(coalesce(p->>'nombres', '')), '\s+', ' ', 'g');
  v_ape     text := regexp_replace(trim(coalesce(p->>'apellidos', '')), '\s+', ' ', 'g');
  v_wsp     text := regexp_replace(coalesce(p->>'whatsapp', ''), '[^0-9]', '', 'g');
  v_n       int  := coalesce((p->>'cantidad')::int, 1);
  v_estado  text := coalesce(nullif(p->>'estado', ''), 'pagado');
  v_desde   int  := (nullif(p->>'desde', ''))::int;
  v_compra  text := 'C' || public.codigo_aleatorio(11);
  v_ocupado text;
begin
  if v_yo is null then perform public.rumbo_error('Inicia sesión con tu cuenta del equipo.'); end if;
  if length(public.rifa_normalizar(v_nom)) < 2 or length(v_nom) > 80 then perform public.rumbo_error('Escribe los nombres.'); end if;
  if length(public.rifa_normalizar(v_ape)) < 2 or length(v_ape) > 80 then perform public.rumbo_error('Escribe los apellidos.'); end if;
  if v_wsp <> '' and length(v_wsp) not between 9 and 15 then perform public.rumbo_error('El WhatsApp debe tener 9 dígitos.'); end if;
  if v_n not between 1 and 100 then perform public.rumbo_error('Genera entre 1 y 100 tickets por vez.'); end if;
  if v_estado not in ('pagado', 'pendiente') then perform public.rumbo_error('Estado de pago no válido.'); end if;

  -- El bloqueo de la fila evita que dos personas reciban el mismo número a la vez.
  select id, numero_inicial into v_rifa, v_inicial from public.rifas where activa for update;
  if v_rifa is null then perform public.rumbo_error('No hay una rifa activa.'); end if;

  if v_desde is null then
    select greatest(coalesce(max(numero), 0) + 1, v_inicial) into v_desde from public.rifa_tickets where rifa_id = v_rifa;
  end if;
  if v_desde < 1 or v_desde + v_n - 1 > 999999 then perform public.rumbo_error('El número debe estar entre 1 y 999999.'); end if;
  select string_agg(lpad(numero::text, 6, '0'), ', ' order by numero) into v_ocupado
    from public.rifa_tickets where rifa_id = v_rifa and numero between v_desde and v_desde + v_n - 1;
  if v_ocupado is not null then perform public.rumbo_error('Ya están ocupados: ' || v_ocupado); end if;

  return query
    insert into public.rifa_tickets (rifa_id, numero, codigo, compra, nombres, apellidos, whatsapp, estado, metodo_pago,
                                     red_social, promotor, area, fecha_venta, creado_por)
    select v_rifa, g, 'T' || public.codigo_aleatorio(11), v_compra, v_nom, v_ape, v_wsp, v_estado,
           left(trim(coalesce(p->>'metodo_pago', '')), 40), left(trim(coalesce(p->>'red_social', '')), 80),
           left(trim(coalesce(p->>'promotor', '')), 80), left(trim(coalesce(p->>'area', '')), 80),
           coalesce((nullif(p->>'fecha_venta', ''))::date, (now() at time zone 'America/Lima')::date), v_yo
    from generate_series(v_desde, v_desde + v_n - 1) g
    returning *;
end $$;

-- Carga las filas de la hoja de ventas. Cada fila ya trae su número (columna ORDEN).
-- p: [{ numero, nombres, apellidos, whatsapp, red_social, promotor, area, fecha_venta, metodo_pago }]
-- Los números que ya existen no se tocan. Las filas de una misma persona comparten enlace.
create or replace function public.rifa_importar(p jsonb) returns setof public.rifa_tickets
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_yo   uuid := public.mi_miembro();
  v_rifa text;
  v_mal  text;
begin
  if v_yo is null then perform public.rumbo_error('Inicia sesión con tu cuenta del equipo.'); end if;
  if jsonb_typeof(p) is distinct from 'array' or jsonb_array_length(p) not between 1 and 2000 then
    perform public.rumbo_error('Importa entre 1 y 2000 filas por vez.');
  end if;
  select string_agg(coalesce(x->>'numero', 'sin número'), ', ') into v_mal from jsonb_array_elements(p) x
  where coalesce(x->>'numero', '') !~ '^[0-9]{1,6}$' or public.rifa_normalizar(x->>'nombres') = '' or public.rifa_normalizar(x->>'apellidos') = '';
  if v_mal is not null then perform public.rumbo_error('Faltan datos en estas filas: ' || left(v_mal, 200)); end if;

  select id into v_rifa from public.rifas where activa for update;
  if v_rifa is null then perform public.rumbo_error('No hay una rifa activa.'); end if;

  return query
    with filas as (
      select (x->>'numero')::int as numero, left(trim(x->>'nombres'), 80) as nombres, left(trim(x->>'apellidos'), 80) as apellidos,
             left(regexp_replace(coalesce(x->>'whatsapp', ''), '[^0-9]', '', 'g'), 15) as whatsapp,
             left(trim(coalesce(x->>'red_social', '')), 80) as red_social, left(trim(coalesce(x->>'promotor', '')), 80) as promotor,
             left(trim(coalesce(x->>'area', '')), 80) as area, left(trim(coalesce(x->>'metodo_pago', '')), 40) as metodo_pago,
             coalesce((nullif(x->>'fecha_venta', ''))::date, (now() at time zone 'America/Lima')::date) as fecha_venta
      from jsonb_array_elements(p) x
    ), personas as materialized (
      select n, a, w, 'C' || public.codigo_aleatorio(11) as compra
      from (select distinct public.rifa_normalizar(nombres) n, public.rifa_normalizar(apellidos) a, whatsapp w from filas) d
    )
    insert into public.rifa_tickets (rifa_id, numero, codigo, compra, nombres, apellidos, whatsapp, estado, metodo_pago,
                                     red_social, promotor, area, fecha_venta, creado_por)
    select v_rifa, f.numero, 'T' || public.codigo_aleatorio(11), c.compra, f.nombres, f.apellidos, f.whatsapp,
           case when f.metodo_pago = '' then 'pendiente' else 'pagado' end, f.metodo_pago,
           f.red_social, f.promotor, f.area, f.fecha_venta, v_yo
    from filas f join personas c on c.n = public.rifa_normalizar(f.nombres) and c.a = public.rifa_normalizar(f.apellidos) and c.w = f.whatsapp
    on conflict (rifa_id, numero) do nothing
    returning *;
end $$;

-- Fecha, hora, aporte y ganadores. p: { fecha, hora, precio, ganadores: { "1": 25, "2": null } }
create or replace function public.rifa_guardar_evento(p jsonb) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  r      public.rifas%rowtype;
  v_mal  text;
begin
  if not public.es_coordinador() then perform public.rumbo_error('Solo coordinación puede cambiar el evento.'); end if;
  select * into r from public.rifas where activa for update;
  if not found then perform public.rumbo_error('No hay una rifa activa.'); end if;

  select string_agg(g.value, ', ') into v_mal
  from jsonb_each_text(coalesce(p->'ganadores', '{}')) g
  where g.value is not null and not exists (
    select 1 from public.rifa_tickets t where t.rifa_id = r.id and t.numero = g.value::int and t.estado = 'pagado');
  if v_mal is not null then perform public.rumbo_error('No hay un ticket pagado con este número: ' || v_mal); end if;

  update public.rifas set
    fecha   = coalesce((nullif(p->>'fecha', ''))::date, fecha),
    hora    = left(coalesce(p->>'hora', hora), 40),
    precio  = coalesce((nullif(p->>'precio', ''))::numeric, precio),
    premios = (select jsonb_agg(case when coalesce(p->'ganadores', '{}') ? (x->>'puesto')
                 then jsonb_set(x, '{ganador}', p->'ganadores'->(x->>'puesto')) else x end order by (x->>'puesto')::int)
               from jsonb_array_elements(premios) x)
  where id = r.id;
end $$;

-- ---------------------------------------------------------------------
-- 5. SEGURIDAD
--    El público no toca las tablas: solo usa las funciones de la sección 3.
-- ---------------------------------------------------------------------
alter table public.rifas        enable row level security;
alter table public.rifa_tickets enable row level security;

revoke all on public.rifas, public.rifa_tickets from public, anon, authenticated;
grant select on public.rifas, public.rifa_tickets to authenticated;
grant update (nombres, apellidos, whatsapp, estado, metodo_pago, red_social, promotor, area, fecha_venta) on public.rifa_tickets to authenticated;
grant all on public.rifas, public.rifa_tickets to service_role;

drop policy if exists rumbo_rifas_leer on public.rifas;
create policy rumbo_rifas_leer on public.rifas for select to authenticated using (public.mi_miembro() is not null);
drop policy if exists rumbo_rtickets_leer on public.rifa_tickets;
create policy rumbo_rtickets_leer on public.rifa_tickets for select to authenticated using (public.mi_miembro() is not null);
drop policy if exists rumbo_rtickets_editar on public.rifa_tickets;
create policy rumbo_rtickets_editar on public.rifa_tickets for update to authenticated
  using (public.mi_miembro() is not null) with check (public.mi_miembro() is not null);

do $$
declare f text;
begin
  foreach f in array array['public.rifa_publica()', 'public.rifa_buscar_numero(int)',
    'public.rifa_buscar_nombre(text, text)', 'public.rifa_ver_codigo(text)'] loop
    execute format('grant execute on function %s to anon, authenticated, service_role', f);
  end loop;
  foreach f in array array['public.rifa_generar(jsonb)', 'public.rifa_importar(jsonb)', 'public.rifa_guardar_evento(jsonb)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;

-- Fin del archivo 4. ✔
