-- =====================================================================
--  RUMBO · Eliminar tickets de la rifa
--  ARCHIVO 5: se ejecuta después de 04_rifa.sql
--
--  Cómo usarlo:
--    Supabase → SQL Editor → "New query" → pega TODO este archivo → "Run".
--    Debe terminar con "Success. No rows returned".
--
--  Ejecutarlo no borra nada: solo permite usar el botón Eliminar de
--  rifa-equipo.html. Es seguro volver a ejecutarlo.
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

-- Fin del archivo 5. ✔
