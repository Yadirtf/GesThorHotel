-- Cierre del día (#109, ADR-0042): qué días revisó y cerró una persona en cada sede. Solo se agrega y nada depende de
-- que exista: la API anterior sigue funcionando.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.cierres_dia (
  empresa_id uuid NOT NULL,
  sede_id uuid NOT NULL,
  fecha date NOT NULL,
  -- Las activas al cerrar: el inventario cambia, y sin esto la ocupación de ese día no se podría volver a sacar (#110).
  habitaciones integer NOT NULL,
  PRIMARY KEY (empresa_id, sede_id, fecha),
  CONSTRAINT cierres_dia_sede FOREIGN KEY (empresa_id, sede_id) REFERENCES public.sedes (empresa_id, id),
  CONSTRAINT cierres_dia_fecha CHECK (fecha BETWEEN '2020-01-01' AND '2101-01-01'),
  CONSTRAINT cierres_dia_habitaciones CHECK (habitaciones >= 0)
);
--> statement-breakpoint
ALTER TABLE public.cierres_dia ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.cierres_dia FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS aislamiento ON public.cierres_dia;
--> statement-breakpoint
CREATE POLICY aislamiento ON public.cierres_dia FOR ALL
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (empresa_id = public.app_empresa_id() AND sede_id = ANY (public.app_sedes()))
  WITH CHECK (empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id());
--> statement-breakpoint
-- Escribir pide además poder leer: el disparador busca el último cerrado con la política de arriba.
DROP POLICY IF EXISTS cerrar_lo_que_se_ve ON public.cierres_dia;
--> statement-breakpoint
CREATE POLICY cerrar_lo_que_se_ve ON public.cierres_dia AS RESTRICTIVE FOR INSERT
  TO gesthor_app, gesthor_worker, gesthor_lectura
  WITH CHECK (sede_id = ANY (public.app_sedes()));
--> statement-breakpoint
GRANT SELECT, INSERT (empresa_id, sede_id, fecha, habitaciones) ON public.cierres_dia TO gesthor_app;
--> statement-breakpoint
-- Un día se cierra cuando su noche terminó (5:00 a. m.) y después del anterior, sin saltos. El primero puede ser cualquiera
-- que ya terminó. VOLATILE, como es por defecto: al insertar varios, cada uno ve los de su misma sentencia.
CREATE OR REPLACE FUNCTION public.cerrar_dias_en_orden() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE
  ultimo date;
BEGIN
  SELECT max(c.fecha) INTO ultimo FROM public.cierres_dia c
   WHERE c.empresa_id = NEW.empresa_id AND c.sede_id = NEW.sede_id;
  IF NEW.fecha >= ((clock_timestamp() AT TIME ZONE 'America/Bogota') - interval '5 hours')::date
      OR NEW.fecha <> ultimo + 1 THEN
    RAISE EXCEPTION 'cierres_dia: se cierra un día terminado y después del anterior'
      USING ERRCODE = '23514', CONSTRAINT = 'cerrar_dias_en_orden';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.cerrar_dias_en_orden() FROM PUBLIC;
--> statement-breakpoint
DROP TRIGGER IF EXISTS cerrar_dias_en_orden ON public.cierres_dia;
--> statement-breakpoint
CREATE TRIGGER cerrar_dias_en_orden BEFORE INSERT ON public.cierres_dia
  FOR EACH ROW EXECUTE FUNCTION public.cerrar_dias_en_orden();
--> statement-breakpoint
-- Quien debía irse y sigue sin check-out. Son pocas a la vez, sin importar cuántos años de historia haya.
CREATE INDEX IF NOT EXISTS estadias_sin_salida ON public.estadias (empresa_id, sede_id, salida)
  WHERE llegada_id IS NOT NULL AND salida_id IS NULL AND liberada_por IS NULL;
