-- Noches ocupadas de cada habitación (#73). Huésped, precio y estado son de la reserva (#80).
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.estadias (
  empresa_id uuid NOT NULL,
  sede_id uuid NOT NULL,
  id uuid NOT NULL,
  habitacion_id uuid NOT NULL,
  -- La noche de la salida no se ocupa: [entrada, salida).
  entrada date NOT NULL,
  salida date NOT NULL,
  PRIMARY KEY (empresa_id, id),
  -- Sin cascada: una habitación con historia no se elimina.
  CONSTRAINT estadias_habitacion FOREIGN KEY (empresa_id, sede_id, habitacion_id)
    REFERENCES public.habitaciones (empresa_id, sede_id, id),
  CONSTRAINT estadias_fechas CHECK (entrada >= DATE '2020-01-01' AND salida <= DATE '2101-01-01'
    AND salida > entrada AND salida - entrada <= 366),
  -- Con la sede: sin ella, el error delataría si una habitación de otra sede está ocupada.
  CONSTRAINT estadias_sin_cruces EXCLUDE USING gist (
    empresa_id WITH =, sede_id WITH =, habitacion_id WITH =, daterange(entrada, salida, '[)') WITH &&)
);
--> statement-breakpoint
-- Con RLS, && no usa el índice (no es leakproof): se lee con salida > x AND entrada < y.
CREATE INDEX IF NOT EXISTS estadias_por_salida
  ON public.estadias (empresa_id, sede_id, salida, entrada, habitacion_id);
--> statement-breakpoint
ALTER TABLE public.estadias ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.estadias FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS aislamiento ON public.estadias;
--> statement-breakpoint
CREATE POLICY aislamiento ON public.estadias FOR ALL
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (empresa_id = public.app_empresa_id() AND sede_id = ANY (public.app_sedes()))
  WITH CHECK (empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id());
--> statement-breakpoint
-- Hoy nadie cambia ni borra estadías; quedan puestas para cuando #85 y #103 den ese permiso (#187).
DROP POLICY IF EXISTS cambiar_en_sede_activa ON public.estadias;
--> statement-breakpoint
CREATE POLICY cambiar_en_sede_activa ON public.estadias AS RESTRICTIVE FOR UPDATE
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (sede_id = public.app_sede_id());
--> statement-breakpoint
DROP POLICY IF EXISTS borrar_en_sede_activa ON public.estadias;
--> statement-breakpoint
CREATE POLICY borrar_en_sede_activa ON public.estadias AS RESTRICTIVE FOR DELETE
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (sede_id = public.app_sede_id());
--> statement-breakpoint
GRANT SELECT, INSERT (empresa_id, sede_id, id, habitacion_id, entrada, salida)
  ON public.estadias TO gesthor_app;
--> statement-breakpoint
-- Regla de reservas sobre una tabla de habitaciones, que no puede depender de reservas (ADR-0014). VOLATILE a
-- propósito: si el UPDATE esperó a una venta en curso, aquí ya la ve confirmada.
CREATE OR REPLACE FUNCTION public.habitacion_sin_noches_vendidas() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.estadias e
              WHERE e.empresa_id = NEW.empresa_id AND e.sede_id = NEW.sede_id
                AND e.habitacion_id = NEW.id
                AND e.salida > (now() AT TIME ZONE 'America/Bogota')::date) THEN
    RAISE EXCEPTION 'habitaciones: tiene noches vendidas desde hoy'
      USING ERRCODE = '23503', CONSTRAINT = 'habitaciones_con_noches_vendidas';
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.habitacion_sin_noches_vendidas() FROM PUBLIC;
--> statement-breakpoint
DROP TRIGGER IF EXISTS habitacion_sin_noches_vendidas ON public.habitaciones;
--> statement-breakpoint
CREATE TRIGGER habitacion_sin_noches_vendidas AFTER UPDATE OF estado ON public.habitaciones
  FOR EACH ROW WHEN (OLD.estado = 'activa' AND NEW.estado = 'inactiva')
  EXECUTE FUNCTION public.habitacion_sin_noches_vendidas();
