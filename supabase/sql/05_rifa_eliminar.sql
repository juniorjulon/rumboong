-- =====================================================================
--  RUMBO · Eliminar tickets de la rifa y corregir su número
--  ARCHIVO 5: se ejecuta después de 04_rifa.sql
--
--  Cómo usarlo:
--    Supabase → SQL Editor → "New query" → pega TODO este archivo → "Run".
--    Debe terminar con "Success. No rows returned".
--
--  Ejecutarlo no borra ni cambia tickets: solo permite usar en
--  rifa-equipo.html el botón Eliminar y corregir el número de un ticket.
--  Es seguro volver a ejecutarlo.
-- =====================================================================

-- Borra para siempre los tickets elegidos de la rifa activa. Devuelve cuántos borró.
-- Solo coordinación. Un ticket ganador no se puede borrar.
create or replace function public.rifa_eliminar(p_numeros int[]) returns int
language plpgsql security definer set search_path = public, extensions as $$
declare
  r        public.rifas%rowtype;
  v_gana   text;
  v_total  int;
begin
  if not coalesce(public.es_coordinador(), false) then perform public.rumbo_error('Solo coordinación puede eliminar tickets.'); end if;
  if coalesce(cardinality(p_numeros), 0) = 0 then perform public.rumbo_error('Elige al menos un ticket.'); end if;

  select * into r from public.rifas where activa for update;
  if not found then perform public.rumbo_error('No hay una rifa activa.'); end if;

  select string_agg(p->>'ganador', ', ') into v_gana
  from jsonb_array_elements(r.premios) p where (p->>'ganador')::int = any(p_numeros);
  if v_gana is not null then perform public.rumbo_error('Este ticket figura como ganador y no se puede eliminar: ' || v_gana); end if;

  delete from public.rifa_tickets where rifa_id = r.id and numero = any(p_numeros);
  get diagnostics v_total = row_count;
  return v_total;
end $$;

revoke all on function public.rifa_eliminar(int[]) from public, anon;
grant execute on function public.rifa_eliminar(int[]) to authenticated, service_role;

-- Cambia el número de un ticket. El código del QR no cambia: los QR ya enviados siguen funcionando.
-- Solo coordinación. No permite un número ocupado.
create or replace function public.rifa_renumerar(p_de int, p_a int) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  r public.rifas%rowtype;
begin
  if not coalesce(public.es_coordinador(), false) then perform public.rumbo_error('Solo coordinación puede cambiar el número de un ticket.'); end if;
  if p_a is null or p_a not between 1 and 999999 then perform public.rumbo_error('El número debe estar entre 1 y 999999.'); end if;

  select * into r from public.rifas where activa for update;
  if not found then perform public.rumbo_error('No hay una rifa activa.'); end if;
  if p_de = p_a then return; end if;
  if exists (select 1 from jsonb_array_elements(r.premios) p where (p->>'ganador')::int = p_de) then
    perform public.rumbo_error('Este ticket figura como ganador y su número no se puede cambiar.');
  end if;
  if exists (select 1 from public.rifa_tickets where rifa_id = r.id and numero = p_a) then
    perform public.rumbo_error('El número ' || p_a || ' ya está ocupado.');
  end if;

  update public.rifa_tickets set numero = p_a where rifa_id = r.id and numero = p_de;
  if not found then perform public.rumbo_error('No existe el ticket ' || p_de || '. Actualiza la página.'); end if;
end $$;

revoke all on function public.rifa_renumerar(int, int) from public, anon;
grant execute on function public.rifa_renumerar(int, int) to authenticated, service_role;

-- Fin del archivo 5. ✔
