-- Check-out (#102, ADR-0035): cuándo se fue el huésped. Solo se agrega: deshacer una salida la deja anotada y la estadía
-- deja de señalarla. La API anterior sigue funcionando: no usa nada de esto.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
-- Primero las reservas, como una venta: al revés, las dos podrían esperarse.
LOCK TABLE public.reservas IN SHARE ROW EXCLUSIVE MODE;
--> statement-breakpoint
LOCK TABLE public.estadias IN ACCESS EXCLUSIVE MODE;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.salidas (
  empresa_id uuid NOT NULL,
  sede_id uuid NOT NULL,
  -- Lo genera la app: un reintento no registra dos.
  id uuid NOT NULL,
  reserva_id uuid NOT NULL,
  -- La pone la base: la API no tiene permiso para escribirla.
  registrada_en timestamptz(3) NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (empresa_id, id),
  CONSTRAINT salidas_de_reserva UNIQUE (empresa_id, sede_id, reserva_id, id),
  CONSTRAINT salidas_reserva FOREIGN KEY (empresa_id, sede_id, reserva_id)
    REFERENCES public.reservas (empresa_id, sede_id, id)
);
--> statement-breakpoint
ALTER TABLE public.salidas ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.salidas FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS aislamiento ON public.salidas;
--> statement-breakpoint
CREATE POLICY aislamiento ON public.salidas FOR ALL
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (empresa_id = public.app_empresa_id() AND sede_id = ANY (public.app_sedes()))
  WITH CHECK (empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id());
--> statement-breakpoint
GRANT SELECT, INSERT (empresa_id, sede_id, id, reserva_id) ON public.salidas TO gesthor_app;
--> statement-breakpoint
-- La vigente; NULL: sigue adentro, no ha llegado, o se deshizo.
ALTER TABLE public.estadias ADD COLUMN IF NOT EXISTS salida_id uuid;
--> statement-breakpoint
ALTER TABLE public.estadias
  DROP CONSTRAINT IF EXISTS estadias_salida_registrada,
  DROP CONSTRAINT IF EXISTS estadias_salio_quien_llego,
  ADD CONSTRAINT estadias_salida_registrada FOREIGN KEY (empresa_id, sede_id, reserva_id, salida_id)
    REFERENCES public.salidas (empresa_id, sede_id, reserva_id, id),
  ADD CONSTRAINT estadias_salio_quien_llego CHECK (salida_id IS NULL OR llegada_id IS NOT NULL);
--> statement-breakpoint
GRANT UPDATE (salida_id) ON public.estadias TO gesthor_app;
--> statement-breakpoint
-- Con el huésped adentro solo se alarga, y cuando ya salió no cambia nada: primero se deshace la salida. Cambiar de
-- habitación es de #103.
CREATE OR REPLACE FUNCTION public.estadia_con_llegada() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE
  igual boolean := NEW.llegada_id IS NOT DISTINCT FROM OLD.llegada_id AND NEW.habitacion_id = OLD.habitacion_id
    AND NEW.entrada = OLD.entrada AND NEW.salida = OLD.salida;
BEGIN
  IF OLD.salida_id IS NOT NULL OR NEW.salida_id IS NOT NULL THEN
    IF NOT igual OR (OLD.salida_id IS NOT NULL AND NEW.salida_id IS NOT NULL)
        OR (NEW.salida_id IS NOT NULL AND NEW.salida > public.hoy_en_hotel()) THEN
      RAISE EXCEPTION 'estadias: la salida se registra o se deshace sola, desde el día en que se va'
        USING ERRCODE = '23514', CONSTRAINT = 'estadia_con_salida';
    END IF;
  ELSIF NEW.llegada_id IS NOT NULL AND (NEW.llegada_id <> OLD.llegada_id
      OR NEW.habitacion_id <> OLD.habitacion_id OR NEW.entrada <> OLD.entrada OR NEW.salida < OLD.salida) THEN
    RAISE EXCEPTION 'estadias: ya llegó, solo se alarga'
      USING ERRCODE = '23514', CONSTRAINT = 'estadia_con_llegada';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS estadia_con_llegada ON public.estadias;
--> statement-breakpoint
CREATE TRIGGER estadia_con_llegada
  BEFORE UPDATE OF habitacion_id, entrada, salida, llegada_id, salida_id ON public.estadias
  FOR EACH ROW WHEN (OLD.llegada_id IS NOT NULL OR NEW.salida_id IS NOT NULL)
  EXECUTE FUNCTION public.estadia_con_llegada();
