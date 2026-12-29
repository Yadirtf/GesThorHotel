-- Cambiar de habitación con el huésped adentro (#103, ADR-0037): la estadía sigue siendo una fila y pasa a la nueva
-- desde hoy; las noches que durmió en la anterior quedan anotadas aparte. La API anterior sigue funcionando.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
-- En el orden en que las toma una venta: al revés, las dos se esperarían.
LOCK TABLE public.habitaciones, public.reservas IN SHARE ROW EXCLUSIVE MODE;
--> statement-breakpoint
LOCK TABLE public.estadias IN ACCESS EXCLUSIVE MODE;
--> statement-breakpoint
-- Desde qué día está en su habitación; NULL: desde que entró. La escribe la base.
ALTER TABLE public.estadias ADD COLUMN IF NOT EXISTS habitacion_desde date;
--> statement-breakpoint
ALTER TABLE public.estadias
  DROP CONSTRAINT IF EXISTS estadias_habitacion_desde,
  DROP CONSTRAINT IF EXISTS estadias_sin_cruces,
  -- Igual a la salida: se cambió y se fue el mismo día.
  ADD CONSTRAINT estadias_habitacion_desde CHECK (habitacion_desde > entrada AND habitacion_desde <= salida),
  -- La misma de 0026: en la nueva solo ocupa desde que pasó.
  ADD CONSTRAINT estadias_sin_cruces EXCLUDE USING gist (
    empresa_id WITH =, sede_id WITH =, habitacion_id WITH =,
    daterange(coalesce(habitacion_desde, entrada), salida, '[)') WITH &&)
    WHERE (liberada_por IS NULL);
--> statement-breakpoint
-- Dónde estuvo antes: noches [desde, hasta). Solo se agrega, y solo al cambiar de habitación.
CREATE TABLE IF NOT EXISTS public.habitaciones_dejadas (
  empresa_id uuid NOT NULL,
  sede_id uuid NOT NULL,
  reserva_id uuid NOT NULL,
  habitacion_id uuid NOT NULL,
  desde date NOT NULL,
  hasta date NOT NULL,
  PRIMARY KEY (empresa_id, sede_id, reserva_id, desde),
  CONSTRAINT habitaciones_dejadas_reserva FOREIGN KEY (empresa_id, sede_id, reserva_id)
    REFERENCES public.reservas (empresa_id, sede_id, id),
  -- Sin cascada: una habitación con historia no se elimina.
  CONSTRAINT habitaciones_dejadas_habitacion FOREIGN KEY (empresa_id, sede_id, habitacion_id)
    REFERENCES public.habitaciones (empresa_id, sede_id, id),
  CONSTRAINT habitaciones_dejadas_fechas CHECK (desde >= DATE '2020-01-01' AND hasta > desde)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS habitaciones_dejadas_por_dia
  ON public.habitaciones_dejadas (empresa_id, sede_id, hasta, desde, habitacion_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS habitaciones_dejadas_por_habitacion
  ON public.habitaciones_dejadas (empresa_id, sede_id, habitacion_id);
--> statement-breakpoint
ALTER TABLE public.habitaciones_dejadas ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.habitaciones_dejadas FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS aislamiento ON public.habitaciones_dejadas;
--> statement-breakpoint
CREATE POLICY aislamiento ON public.habitaciones_dejadas FOR ALL
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (empresa_id = public.app_empresa_id() AND sede_id = ANY (public.app_sedes()))
  WITH CHECK (empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id());
--> statement-breakpoint
GRANT SELECT, INSERT ON public.habitaciones_dejadas TO gesthor_app;
--> statement-breakpoint
-- De 0058: lo que ya pasó no se reescribe. Quien llegó cambia de habitación, y las noches de antes quedan anotadas.
CREATE OR REPLACE FUNCTION public.estadia_pasada_no_cambia() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE
  hoy date := public.hoy_en_hotel();
BEGIN
  IF OLD.salida < hoy OR (OLD.entrada < hoy
      AND ((NEW.habitacion_id <> OLD.habitacion_id AND OLD.llegada_id IS NULL) OR NEW.entrada <> OLD.entrada
        OR (NEW.salida < OLD.salida AND (OLD.llegada_id IS NULL OR NEW.salida < hoy)))) THEN
    RAISE EXCEPTION 'estadias: lo que ya pasó no se cambia'
      USING ERRCODE = '23514', CONSTRAINT = 'estadia_pasada_no_cambia';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
-- De 0058. Cambia de habitación quien llegó y duerme al menos esta noche, sin tocar nada más.
CREATE OR REPLACE FUNCTION public.estadia_con_llegada() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE
  igual boolean := NEW.llegada_id IS NOT DISTINCT FROM OLD.llegada_id AND NEW.habitacion_id = OLD.habitacion_id
    AND NEW.entrada = OLD.entrada AND NEW.salida = OLD.salida;
  primera date := (SELECT l.primera_noche FROM public.llegadas l
                    WHERE l.empresa_id = NEW.empresa_id AND l.id = NEW.llegada_id);
  hoy date := public.hoy_en_hotel();
BEGIN
  IF OLD.salida_id IS NOT NULL OR NEW.salida_id IS NOT NULL THEN
    IF NOT igual OR (OLD.salida_id IS NOT NULL AND NEW.salida_id IS NOT NULL)
        OR (NEW.salida_id IS NOT NULL AND NEW.salida > hoy
          AND (primera IS NULL OR primera > hoy OR NEW.salida <> primera + 1)) THEN
      RAISE EXCEPTION 'estadias: la salida se registra o se deshace sola, desde el día en que se va'
        USING ERRCODE = '23514', CONSTRAINT = 'estadia_con_salida';
    END IF;
  ELSIF NEW.habitacion_id <> OLD.habitacion_id THEN
    IF NEW.llegada_id IS DISTINCT FROM OLD.llegada_id OR NEW.entrada <> OLD.entrada OR NEW.salida <> OLD.salida
        OR OLD.salida <= hoy THEN
      RAISE EXCEPTION 'estadias: ya llegó, cambia de habitación desde hoy y sin mover sus fechas'
        USING ERRCODE = '23514', CONSTRAINT = 'estadia_con_llegada';
    END IF;
  ELSIF NEW.llegada_id IS NOT NULL AND (NEW.llegada_id <> OLD.llegada_id OR NEW.entrada <> OLD.entrada
      OR (NEW.salida < OLD.salida AND (primera IS NULL OR NEW.salida < greatest(hoy, primera + 1)))) THEN
    RAISE EXCEPTION 'estadias: ya llegó, solo se alarga, cambia de habitación o se va antes'
      USING ERRCODE = '23514', CONSTRAINT = 'estadia_con_llegada';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
-- Quien entró hoy no deja noches atrás: es como si siempre hubiera estado en la nueva.
CREATE OR REPLACE FUNCTION public.recordar_desde_cuando() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE
  hoy date := public.hoy_en_hotel();
BEGIN
  IF OLD.entrada < hoy THEN
    NEW.habitacion_desde := hoy;
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.recordar_desde_cuando() FROM PUBLIC;
--> statement-breakpoint
DROP TRIGGER IF EXISTS recordar_desde_cuando ON public.estadias;
--> statement-breakpoint
CREATE TRIGGER recordar_desde_cuando BEFORE UPDATE OF habitacion_id ON public.estadias
  FOR EACH ROW WHEN (OLD.llegada_id IS NOT NULL AND OLD.habitacion_id IS DISTINCT FROM NEW.habitacion_id)
  EXECUTE FUNCTION public.recordar_desde_cuando();
--> statement-breakpoint
-- Desde la primera noche que durmió: quien reservó desde ayer y llegó hoy no estuvo ayer. Y en la del medio de dos cambios
-- el mismo día no durmió nadie.
CREATE OR REPLACE FUNCTION public.anotar_habitacion_dejada() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE
  desde date := coalesce(OLD.habitacion_desde, (SELECT greatest(l.primera_noche, OLD.entrada) FROM public.llegadas l
                                                  WHERE l.empresa_id = OLD.empresa_id AND l.id = OLD.llegada_id));
BEGIN
  IF desde < NEW.habitacion_desde THEN
    INSERT INTO public.habitaciones_dejadas (empresa_id, sede_id, reserva_id, habitacion_id, desde, hasta)
    VALUES (OLD.empresa_id, OLD.sede_id, OLD.reserva_id, OLD.habitacion_id, desde, NEW.habitacion_desde);
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.anotar_habitacion_dejada() FROM PUBLIC;
--> statement-breakpoint
DROP TRIGGER IF EXISTS anotar_habitacion_dejada ON public.estadias;
--> statement-breakpoint
CREATE TRIGGER anotar_habitacion_dejada AFTER UPDATE OF habitacion_id ON public.estadias
  FOR EACH ROW WHEN (OLD.llegada_id IS NOT NULL AND OLD.habitacion_id IS DISTINCT FROM NEW.habitacion_id)
  EXECUTE FUNCTION public.anotar_habitacion_dejada();
--> statement-breakpoint
-- La API tiene permiso de agregar porque el disparador corre con el suyo: sola no puede inventar dónde durmió alguien.
CREATE OR REPLACE FUNCTION public.dejada_solo_al_cambiar() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
BEGIN
  IF pg_trigger_depth() < 2 THEN
    RAISE EXCEPTION 'habitaciones_dejadas: se anota sola al cambiar de habitación'
      USING ERRCODE = '23514', CONSTRAINT = 'habitaciones_dejadas_solo_al_cambiar';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.dejada_solo_al_cambiar() FROM PUBLIC;
--> statement-breakpoint
DROP TRIGGER IF EXISTS dejada_solo_al_cambiar ON public.habitaciones_dejadas;
--> statement-breakpoint
CREATE TRIGGER dejada_solo_al_cambiar BEFORE INSERT ON public.habitaciones_dejadas
  FOR EACH ROW EXECUTE FUNCTION public.dejada_solo_al_cambiar();
--> statement-breakpoint
-- De 0045. Se cuenta desde que está en su habitación, y tampoco se vende la noche que otro ya durmió ahí: solo pasa de
-- madrugada, cuando la noche de ayer todavía se vende.
CREATE OR REPLACE FUNCTION public.estadia_sin_apartadas() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE
  previas text := coalesce(current_setting('app.sedes', true), '');
  suya_desde date := coalesce(NEW.habitacion_desde, NEW.entrada);
  apartada boolean;
  dormida boolean;
BEGIN
  IF NEW.liberada_por IS NOT NULL THEN
    RETURN NULL;
  END IF;
  -- Se puede escribir en la sede activa sin tenerla entre las visibles: sin esto, RLS escondería lo apartado.
  PERFORM set_config('app.sedes', NEW.sede_id::text, true);
  SELECT EXISTS (
    SELECT 1 FROM public.habitaciones_apartadas a
      JOIN public.bloqueos b ON b.empresa_id = a.empresa_id AND b.sede_id = a.sede_id AND b.id = a.bloqueo_id
     WHERE a.empresa_id = NEW.empresa_id AND a.sede_id = NEW.sede_id AND a.habitacion_id = NEW.habitacion_id
       AND NOT a.confirmada AND NOT b.soltado AND b.hasta >= public.hoy_en_hotel()
       AND b.salida > suya_desde AND b.entrada < NEW.salida) INTO apartada;
  SELECT EXISTS (
    SELECT 1 FROM public.habitaciones_dejadas d
      JOIN public.estadias e ON e.empresa_id = d.empresa_id AND e.sede_id = d.sede_id AND e.reserva_id = d.reserva_id
     WHERE d.empresa_id = NEW.empresa_id AND d.sede_id = NEW.sede_id AND d.habitacion_id = NEW.habitacion_id
       AND d.reserva_id <> NEW.reserva_id AND e.liberada_por IS NULL
       AND d.hasta > suya_desde AND d.desde < NEW.salida) INTO dormida;
  PERFORM set_config('app.sedes', previas, true);
  IF apartada OR dormida THEN
    RAISE EXCEPTION 'estadias: la habitación está apartada o alguien ya durmió ahí'
      USING ERRCODE = '23P01', CONSTRAINT = 'estadias_sin_cruces';
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
-- De 0045, con lo mismo: la nueva no estuvo ocupada antes de que pasara.
CREATE OR REPLACE FUNCTION public.apartada_sin_cruces() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE
  suyo public.bloqueos;
BEGIN
  SELECT * INTO STRICT suyo FROM public.bloqueos b
   WHERE b.empresa_id = NEW.empresa_id AND b.sede_id = NEW.sede_id AND b.id = NEW.bloqueo_id;
  IF EXISTS (
    SELECT 1 FROM public.estadias e
     WHERE e.empresa_id = NEW.empresa_id AND e.sede_id = NEW.sede_id AND e.habitacion_id = NEW.habitacion_id
       AND e.liberada_por IS NULL AND e.salida > suyo.entrada
       AND coalesce(e.habitacion_desde, e.entrada) < suyo.salida
  ) OR EXISTS (
    SELECT 1 FROM public.habitaciones_apartadas a
      JOIN public.bloqueos b ON b.empresa_id = a.empresa_id AND b.sede_id = a.sede_id AND b.id = a.bloqueo_id
     WHERE a.empresa_id = NEW.empresa_id AND a.sede_id = NEW.sede_id AND a.habitacion_id = NEW.habitacion_id
       AND a.bloqueo_id <> NEW.bloqueo_id AND NOT a.confirmada AND NOT b.soltado AND b.hasta >= public.hoy_en_hotel()
       AND b.salida > suyo.entrada AND b.entrada < suyo.salida) THEN
    RAISE EXCEPTION 'habitaciones_apartadas: la habitación no está libre'
      USING ERRCODE = '23P01', CONSTRAINT = 'estadias_sin_cruces';
  END IF;
  RETURN NULL;
END
$$;
