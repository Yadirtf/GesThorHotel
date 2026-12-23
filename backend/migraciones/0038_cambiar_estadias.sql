-- Mover una reserva de habitación o cambiarle las fechas (#85, ADR-0017). Las noches que se quedan conservan el precio
-- con que se vendieron; solo se agregan o se quitan las que cambian. La API anterior sigue funcionando: no usa nada de
-- esto y la versión tiene valor por defecto.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
-- En el orden en que las toma una venta. Las dos de una vez: ninguna queda a medio cambiar mientras se espera la otra.
LOCK TABLE public.estadias, public.noches_reserva IN ACCESS EXCLUSIVE MODE;
--> statement-breakpoint
-- Sube con cada cambio: quien decidió mirando una versión anterior no pisa lo que otro hizo.
ALTER TABLE public.estadias ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE public.estadias
  DROP CONSTRAINT IF EXISTS estadias_version,
  ADD CONSTRAINT estadias_version CHECK (version >= 1);
--> statement-breakpoint
GRANT UPDATE (habitacion_id, entrada, salida, version) ON public.estadias TO gesthor_app;
--> statement-breakpoint
DROP POLICY IF EXISTS quitar_solo_por_venir ON public.noches_reserva;
--> statement-breakpoint
-- Lo que ya se durmió y lo que se canceló no se toca: es historia y de ahí sale lo que se cobra.
CREATE POLICY quitar_solo_por_venir ON public.noches_reserva AS RESTRICTIVE FOR DELETE
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (fecha >= (now() AT TIME ZONE 'America/Bogota')::date
    AND NOT EXISTS (SELECT 1 FROM public.cancelaciones c
                     WHERE c.empresa_id = noches_reserva.empresa_id AND c.sede_id = noches_reserva.sede_id
                       AND c.reserva_id = noches_reserva.reserva_id));
--> statement-breakpoint
GRANT DELETE ON public.noches_reserva TO gesthor_app;
--> statement-breakpoint
-- Lo que ya pasó no se reescribe: una terminada queda como fue, y de una que ya empezó solo cambia la salida.
CREATE OR REPLACE FUNCTION public.estadia_pasada_no_cambia() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE
  hoy date := (now() AT TIME ZONE 'America/Bogota')::date;
BEGIN
  IF OLD.salida < hoy OR (OLD.entrada < hoy
      AND (NEW.habitacion_id <> OLD.habitacion_id OR NEW.entrada <> OLD.entrada OR NEW.salida < OLD.salida)) THEN
    RAISE EXCEPTION 'estadias: lo que ya pasó no se cambia'
      USING ERRCODE = '23514', CONSTRAINT = 'estadia_pasada_no_cambia';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.estadia_pasada_no_cambia() FROM PUBLIC;
--> statement-breakpoint
DROP TRIGGER IF EXISTS estadia_pasada_no_cambia ON public.estadias;
--> statement-breakpoint
CREATE TRIGGER estadia_pasada_no_cambia BEFORE UPDATE OF habitacion_id, entrada, salida ON public.estadias
  FOR EACH ROW WHEN (OLD.habitacion_id IS DISTINCT FROM NEW.habitacion_id
    OR OLD.entrada IS DISTINCT FROM NEW.entrada OR OLD.salida IS DISTINCT FROM NEW.salida)
  EXECUTE FUNCTION public.estadia_pasada_no_cambia();
--> statement-breakpoint
-- Cada noche que ocupa la estadía tiene su precio, y ninguna otra. Se mira al confirmar, cuando ya se escribieron las
-- dos tablas, y siempre en la sede de la fila: con el contexto en otra, RLS escondería la estadía y pasaría.
-- Al cambiar las fechas se cuentan todas, una sola vez.
CREATE OR REPLACE FUNCTION public.estadia_con_sus_noches() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE
  empresa text := coalesce(current_setting('app.empresa_id', true), '');
  sedes text := coalesce(current_setting('app.sedes', true), '');
  descuadrada boolean;
BEGIN
  PERFORM set_config('app.empresa_id', NEW.empresa_id::text, true), set_config('app.sedes', NEW.sede_id::text, true);
  SELECT EXISTS (
    SELECT 1 FROM public.estadias e
     WHERE e.empresa_id = NEW.empresa_id AND e.sede_id = NEW.sede_id AND e.reserva_id = NEW.reserva_id
       AND (SELECT count(*) FILTER (WHERE n.fecha >= e.entrada AND n.fecha < e.salida) <> e.salida - e.entrada
                OR count(*) <> e.salida - e.entrada
              FROM public.noches_reserva n
             WHERE n.empresa_id = e.empresa_id AND n.sede_id = e.sede_id AND n.reserva_id = e.reserva_id))
    INTO descuadrada;
  PERFORM set_config('app.empresa_id', empresa, true), set_config('app.sedes', sedes, true);
  IF descuadrada THEN
    RAISE EXCEPTION 'estadias: sus noches no son las que se cobran'
      USING ERRCODE = '23514', CONSTRAINT = 'estadias_con_sus_noches';
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
-- Al agregar o quitar una noche se mira solo esa: contarlas todas por cada fila crecería al cuadrado.
CREATE OR REPLACE FUNCTION public.noche_de_su_estadia() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE
  empresa text := coalesce(current_setting('app.empresa_id', true), '');
  sedes text := coalesce(current_setting('app.sedes', true), '');
  fila public.noches_reserva := CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  descuadrada boolean;
BEGIN
  PERFORM set_config('app.empresa_id', fila.empresa_id::text, true), set_config('app.sedes', fila.sede_id::text, true);
  SELECT EXISTS (
    SELECT 1 FROM public.estadias e
     WHERE e.empresa_id = fila.empresa_id AND e.sede_id = fila.sede_id AND e.reserva_id = fila.reserva_id
       AND (fila.fecha >= e.entrada AND fila.fecha < e.salida) <> EXISTS (
             SELECT 1 FROM public.noches_reserva n
              WHERE n.empresa_id = fila.empresa_id AND n.sede_id = fila.sede_id
                AND n.reserva_id = fila.reserva_id AND n.fecha = fila.fecha))
    INTO descuadrada;
  PERFORM set_config('app.empresa_id', empresa, true), set_config('app.sedes', sedes, true);
  IF descuadrada THEN
    RAISE EXCEPTION 'estadias: sus noches no son las que se cobran'
      USING ERRCODE = '23514', CONSTRAINT = 'estadias_con_sus_noches';
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.estadia_con_sus_noches(), public.noche_de_su_estadia() FROM PUBLIC;
--> statement-breakpoint
DROP TRIGGER IF EXISTS estadias_con_sus_noches ON public.estadias;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER estadias_con_sus_noches AFTER UPDATE OF entrada, salida ON public.estadias
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.estadia_con_sus_noches();
--> statement-breakpoint
DROP TRIGGER IF EXISTS noches_de_su_estadia ON public.noches_reserva;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER noches_de_su_estadia AFTER INSERT OR DELETE ON public.noches_reserva
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.noche_de_su_estadia();
