-- Cancelar una reserva o marcar que no llegó (#95, ADR-0017): por qué, cuánto corresponde cobrar y sus noches libres.
-- Nada se edita ni se borra: solo se inserta la cancelación y la estadía apunta a ella. La API anterior sigue viendo
-- ocupado lo que se suelte: puede negar una venta, nunca vender dos veces.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
-- Antes que nada: una venta en curso toma estadias y luego reservas. En el otro orden, las dos se bloquearían.
LOCK TABLE public.estadias IN ACCESS EXCLUSIVE MODE;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.cancelaciones (
  empresa_id uuid NOT NULL,
  sede_id uuid NOT NULL,
  reserva_id uuid NOT NULL,
  motivo text NOT NULL,
  -- Se guarda porque depende del instante en que se canceló. La cobra el folio (#86).
  penalidad numeric(18,2) NOT NULL,
  PRIMARY KEY (empresa_id, sede_id, reserva_id),
  CONSTRAINT cancelaciones_reserva FOREIGN KEY (empresa_id, sede_id, reserva_id)
    REFERENCES public.reservas (empresa_id, sede_id, id),
  CONSTRAINT cancelaciones_motivo CHECK (motivo IN ('huesped', 'hotel', 'no-show')),
  -- Tope: el 20 % de 366 noches de 2.000 millones.
  CONSTRAINT cancelaciones_penalidad CHECK (penalidad BETWEEN 0 AND 146400000000
    AND penalidad = trunc(penalidad) AND (motivo <> 'hotel' OR penalidad = 0))
);
--> statement-breakpoint
ALTER TABLE public.cancelaciones ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.cancelaciones FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS aislamiento ON public.cancelaciones;
--> statement-breakpoint
CREATE POLICY aislamiento ON public.cancelaciones FOR ALL
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (empresa_id = public.app_empresa_id() AND sede_id = ANY (public.app_sedes()))
  WITH CHECK (empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id());
--> statement-breakpoint
GRANT SELECT, INSERT (empresa_id, sede_id, reserva_id, motivo, penalidad)
  ON public.cancelaciones TO gesthor_app;
--> statement-breakpoint
-- Apunta a la cancelación, no es un sí o no: así la base no suelta noches que nadie canceló.
ALTER TABLE public.estadias ADD COLUMN IF NOT EXISTS liberada_por uuid;
--> statement-breakpoint
ALTER TABLE public.estadias
  DROP CONSTRAINT IF EXISTS estadias_liberada,
  DROP CONSTRAINT IF EXISTS estadias_liberada_por_la_suya,
  DROP CONSTRAINT IF EXISTS estadias_sin_cruces,
  ADD CONSTRAINT estadias_liberada FOREIGN KEY (empresa_id, sede_id, liberada_por)
    REFERENCES public.cancelaciones (empresa_id, sede_id, reserva_id),
  ADD CONSTRAINT estadias_liberada_por_la_suya CHECK (liberada_por = reserva_id),
  -- La misma de 0018, sin contar lo que ya se soltó.
  ADD CONSTRAINT estadias_sin_cruces EXCLUDE USING gist (
    empresa_id WITH =, sede_id WITH =, habitacion_id WITH =, daterange(entrada, salida, '[)') WITH &&)
    WHERE (liberada_por IS NULL);
--> statement-breakpoint
DROP POLICY IF EXISTS liberar_una_vez ON public.estadias;
--> statement-breakpoint
-- Lo que se soltó no vuelve a ocuparse. WITH CHECK (true): sin él se exigiría lo mismo a la fila nueva.
CREATE POLICY liberar_una_vez ON public.estadias AS RESTRICTIVE FOR UPDATE
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (liberada_por IS NULL) WITH CHECK (true);
--> statement-breakpoint
GRANT UPDATE (liberada_por) ON public.estadias TO gesthor_app;
--> statement-breakpoint
-- Las reglas de 0018 y 0025, sin contar lo que ya se soltó.
CREATE OR REPLACE FUNCTION public.habitacion_sin_noches_vendidas() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.estadias e
              WHERE e.empresa_id = NEW.empresa_id AND e.sede_id = NEW.sede_id
                AND e.habitacion_id = NEW.id
                AND e.liberada_por IS NULL AND e.salida > (now() AT TIME ZONE 'America/Bogota')::date) THEN
    RAISE EXCEPTION 'habitaciones: tiene noches vendidas desde hoy'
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
                    AND e.liberada_por IS NULL AND e.salida > (now() AT TIME ZONE 'America/Bogota')::date) INTO vendidas;
  PERFORM set_config('app.sedes', previas, true);
  IF vendidas THEN
    RAISE EXCEPTION 'sedes: tiene noches vendidas desde hoy'
      USING ERRCODE = '23503', CONSTRAINT = 'sedes_con_noches_vendidas';
  END IF;
  RETURN NULL;
END
$$;
