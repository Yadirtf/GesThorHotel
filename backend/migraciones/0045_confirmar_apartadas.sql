-- Confirmar lo apartado para un grupo (#93, ADR-0027): la habitación apartada pasa a reserva y deja de contar como
-- apartada. La API anterior la sigue viendo apartada hasta que el lote venza: no la ofrece ni aunque la cancelen.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE public.habitaciones_apartadas ADD COLUMN IF NOT EXISTS confirmada boolean NOT NULL DEFAULT false;
--> statement-breakpoint
GRANT UPDATE (confirmada) ON public.habitaciones_apartadas TO gesthor_app;
--> statement-breakpoint
DROP POLICY IF EXISTS confirmar_una_vez ON public.habitaciones_apartadas;
--> statement-breakpoint
DROP POLICY IF EXISTS cambiar_en_sede_activa ON public.habitaciones_apartadas;
--> statement-breakpoint
CREATE POLICY cambiar_en_sede_activa ON public.habitaciones_apartadas AS RESTRICTIVE FOR UPDATE
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (sede_id = public.app_sede_id());
--> statement-breakpoint
-- Sin vuelta atrás: esas noches ya son de una reserva.
CREATE POLICY confirmar_una_vez ON public.habitaciones_apartadas AS RESTRICTIVE FOR UPDATE
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (NOT confirmada) WITH CHECK (confirmada);
--> statement-breakpoint
-- Las reglas de 0044, sin contar lo confirmado.
CREATE OR REPLACE FUNCTION public.estadia_sin_apartadas() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE
  previas text := coalesce(current_setting('app.sedes', true), '');
  apartada boolean;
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
       AND b.salida > NEW.entrada AND b.entrada < NEW.salida) INTO apartada;
  PERFORM set_config('app.sedes', previas, true);
  IF apartada THEN
    RAISE EXCEPTION 'estadias: la habitación está apartada'
      USING ERRCODE = '23P01', CONSTRAINT = 'estadias_sin_cruces';
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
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
       AND e.liberada_por IS NULL AND e.salida > suyo.entrada AND e.entrada < suyo.salida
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
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.habitacion_sin_noches_vendidas() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.estadias e
              WHERE e.empresa_id = NEW.empresa_id AND e.sede_id = NEW.sede_id
                AND e.habitacion_id = NEW.id
                AND e.liberada_por IS NULL AND e.salida > public.hoy_en_hotel())
     OR EXISTS (SELECT 1 FROM public.habitaciones_apartadas a
                  JOIN public.bloqueos b
                    ON b.empresa_id = a.empresa_id AND b.sede_id = a.sede_id AND b.id = a.bloqueo_id
                 WHERE a.empresa_id = NEW.empresa_id AND a.sede_id = NEW.sede_id AND a.habitacion_id = NEW.id
                   AND NOT a.confirmada AND NOT b.soltado AND b.hasta >= public.hoy_en_hotel()) THEN
    RAISE EXCEPTION 'habitaciones: tiene noches vendidas o apartadas desde hoy'
      USING ERRCODE = '23503', CONSTRAINT = 'habitaciones_con_noches_vendidas';
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
-- Se prometió un tipo: si la habitación lo cambia antes de confirmarla o liberarla, lo prometido no se podría vender.
CREATE OR REPLACE FUNCTION public.apartada_conserva_tipo() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.habitaciones_apartadas a
               JOIN public.bloqueos b
                 ON b.empresa_id = a.empresa_id AND b.sede_id = a.sede_id AND b.id = a.bloqueo_id
              WHERE a.empresa_id = NEW.empresa_id AND a.sede_id = NEW.sede_id AND a.habitacion_id = NEW.id
                AND NOT a.confirmada AND NOT b.soltado AND b.hasta >= public.hoy_en_hotel()) THEN
    RAISE EXCEPTION 'habitaciones: está apartada para un grupo'
      USING ERRCODE = '23503', CONSTRAINT = 'habitaciones_apartada_conserva_tipo';
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.apartada_conserva_tipo() FROM PUBLIC;
--> statement-breakpoint
DROP TRIGGER IF EXISTS apartada_conserva_tipo ON public.habitaciones;
--> statement-breakpoint
CREATE TRIGGER apartada_conserva_tipo AFTER UPDATE OF tipo_id ON public.habitaciones
  FOR EACH ROW WHEN (OLD.tipo_id IS DISTINCT FROM NEW.tipo_id)
  EXECUTE FUNCTION public.apartada_conserva_tipo();
