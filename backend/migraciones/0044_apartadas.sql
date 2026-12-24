-- Apartar habitaciones para un grupo hasta una fecha (#93, ADR-0027). Se liberan solas: vivo es no soltado y con
-- fecha de hoy en adelante, sin tareas programadas. La API anterior no las ve al ofrecer; los disparadores le niegan
-- la venta con el mismo error de una habitación ocupada.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
-- clock_timestamp: quien esperó el turno pasada la medianoche ya ve el día nuevo.
CREATE OR REPLACE FUNCTION public.hoy_en_hotel() RETURNS date
  LANGUAGE sql VOLATILE PARALLEL SAFE SET search_path = pg_catalog
  AS $$ SELECT (clock_timestamp() AT TIME ZONE 'America/Bogota')::date $$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.hoy_en_hotel() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.hoy_en_hotel() TO gesthor_app, gesthor_worker, gesthor_lectura;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.bloqueos (
  empresa_id uuid NOT NULL,
  sede_id uuid NOT NULL,
  -- Lo pone la app: repetir el envío no aparta dos veces.
  id uuid NOT NULL,
  grupo_id uuid NOT NULL,
  entrada date NOT NULL,
  salida date NOT NULL,
  -- El último día en que siguen apartadas.
  hasta date NOT NULL,
  soltado boolean NOT NULL DEFAULT false,
  PRIMARY KEY (empresa_id, sede_id, id),
  CONSTRAINT bloqueos_grupo FOREIGN KEY (empresa_id, sede_id, grupo_id)
    REFERENCES public.grupos (empresa_id, sede_id, id),
  CONSTRAINT bloqueos_fechas CHECK (entrada >= DATE '2020-01-01' AND salida <= DATE '2101-01-01'
    AND salida > entrada AND salida - entrada <= 31),
  CONSTRAINT bloqueos_hasta CHECK (hasta >= DATE '2020-01-01' AND hasta <= entrada)
);
--> statement-breakpoint
-- Los que podrían seguir vivos: los años de historia no se leen.
CREATE INDEX IF NOT EXISTS bloqueos_por_liberar
  ON public.bloqueos (empresa_id, sede_id, hasta) WHERE NOT soltado;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS bloqueos_de_grupo ON public.bloqueos (empresa_id, sede_id, grupo_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.habitaciones_apartadas (
  empresa_id uuid NOT NULL,
  sede_id uuid NOT NULL,
  bloqueo_id uuid NOT NULL,
  habitacion_id uuid NOT NULL,
  -- El que se prometió: a la habitación le pueden cambiar el suyo.
  tipo_id uuid NOT NULL,
  PRIMARY KEY (empresa_id, sede_id, bloqueo_id, habitacion_id),
  CONSTRAINT habitaciones_apartadas_bloqueo FOREIGN KEY (empresa_id, sede_id, bloqueo_id)
    REFERENCES public.bloqueos (empresa_id, sede_id, id),
  CONSTRAINT habitaciones_apartadas_habitacion FOREIGN KEY (empresa_id, sede_id, habitacion_id)
    REFERENCES public.habitaciones (empresa_id, sede_id, id),
  CONSTRAINT habitaciones_apartadas_tipo FOREIGN KEY (empresa_id, sede_id, tipo_id)
    REFERENCES public.tipos_habitacion (empresa_id, sede_id, id)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS habitaciones_apartadas_por_habitacion
  ON public.habitaciones_apartadas (empresa_id, sede_id, habitacion_id);
--> statement-breakpoint
ALTER TABLE public.bloqueos ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.bloqueos FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.habitaciones_apartadas ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.habitaciones_apartadas FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS aislamiento ON public.bloqueos;
--> statement-breakpoint
CREATE POLICY aislamiento ON public.bloqueos FOR ALL
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (empresa_id = public.app_empresa_id() AND sede_id = ANY (public.app_sedes()))
  WITH CHECK (empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id());
--> statement-breakpoint
DROP POLICY IF EXISTS aislamiento ON public.habitaciones_apartadas;
--> statement-breakpoint
CREATE POLICY aislamiento ON public.habitaciones_apartadas FOR ALL
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (empresa_id = public.app_empresa_id() AND sede_id = ANY (public.app_sedes()))
  WITH CHECK (empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id());
--> statement-breakpoint
DROP POLICY IF EXISTS cambiar_en_sede_activa ON public.bloqueos;
--> statement-breakpoint
CREATE POLICY cambiar_en_sede_activa ON public.bloqueos AS RESTRICTIVE FOR UPDATE
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (sede_id = public.app_sede_id());
--> statement-breakpoint
DROP POLICY IF EXISTS cambiar_lo_vivo ON public.bloqueos;
--> statement-breakpoint
-- Lo que se liberó no revive: otra persona ya pudo comprar esas noches. WITH CHECK (true): sin él no se podría soltar.
CREATE POLICY cambiar_lo_vivo ON public.bloqueos AS RESTRICTIVE FOR UPDATE
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (NOT soltado AND hasta >= public.hoy_en_hotel()) WITH CHECK (true);
--> statement-breakpoint
GRANT SELECT, INSERT (empresa_id, sede_id, id, grupo_id, entrada, salida, hasta), UPDATE (hasta, soltado)
  ON public.bloqueos TO gesthor_app;
--> statement-breakpoint
GRANT SELECT, INSERT (empresa_id, sede_id, bloqueo_id, habitacion_id, tipo_id)
  ON public.habitaciones_apartadas TO gesthor_app;
--> statement-breakpoint
-- Con el turno de reservas tomado nunca llegan a dispararse. Mismo código y nombre que la exclusión de 0018: las dos
-- API ya lo traducen a «no quedan».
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
       AND NOT b.soltado AND b.hasta >= public.hoy_en_hotel()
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
REVOKE EXECUTE ON FUNCTION public.estadia_sin_apartadas() FROM PUBLIC;
--> statement-breakpoint
DROP TRIGGER IF EXISTS estadia_sin_apartadas ON public.estadias;
--> statement-breakpoint
CREATE TRIGGER estadia_sin_apartadas AFTER INSERT OR UPDATE OF habitacion_id, entrada, salida ON public.estadias
  FOR EACH ROW EXECUTE FUNCTION public.estadia_sin_apartadas();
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
       AND a.bloqueo_id <> NEW.bloqueo_id AND NOT b.soltado AND b.hasta >= public.hoy_en_hotel()
       AND b.salida > suyo.entrada AND b.entrada < suyo.salida) THEN
    RAISE EXCEPTION 'habitaciones_apartadas: la habitación no está libre'
      USING ERRCODE = '23P01', CONSTRAINT = 'estadias_sin_cruces';
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.apartada_sin_cruces() FROM PUBLIC;
--> statement-breakpoint
DROP TRIGGER IF EXISTS apartada_sin_cruces ON public.habitaciones_apartadas;
--> statement-breakpoint
CREATE TRIGGER apartada_sin_cruces AFTER INSERT ON public.habitaciones_apartadas
  FOR EACH ROW EXECUTE FUNCTION public.apartada_sin_cruces();
--> statement-breakpoint
-- Las reglas de 0026, contando también lo apartado que sigue vivo.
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
                   AND NOT b.soltado AND b.hasta >= public.hoy_en_hotel()) THEN
    RAISE EXCEPTION 'habitaciones: tiene noches vendidas o apartadas desde hoy'
      USING ERRCODE = '23503', CONSTRAINT = 'habitaciones_con_noches_vendidas';
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.sede_sin_noches_vendidas() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE
  previas text := coalesce(current_setting('app.sedes', true), '');
  vendidas boolean;
BEGIN
  -- Quien la apaga puede estar parado en otra sede: sin esto, RLS escondería las ventas y se apagaría con ellas.
  PERFORM set_config('app.sedes', NEW.id::text, true);
  SELECT EXISTS (SELECT 1 FROM public.estadias e
                  WHERE e.empresa_id = NEW.empresa_id AND e.sede_id = NEW.id
                    AND e.liberada_por IS NULL AND e.salida > public.hoy_en_hotel())
      OR EXISTS (SELECT 1 FROM public.bloqueos b
                  WHERE b.empresa_id = NEW.empresa_id AND b.sede_id = NEW.id
                    AND NOT b.soltado AND b.hasta >= public.hoy_en_hotel()) INTO vendidas;
  PERFORM set_config('app.sedes', previas, true);
  IF vendidas THEN
    RAISE EXCEPTION 'sedes: tiene noches vendidas o apartadas desde hoy'
      USING ERRCODE = '23503', CONSTRAINT = 'sedes_con_noches_vendidas';
  END IF;
  RETURN NULL;
END
$$;
