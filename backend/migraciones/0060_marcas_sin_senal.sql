-- Marcar sin señal (#104, ADR-0038): qué cambio dejó así la habitación. La API anterior sigue funcionando.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE public.estados_habitacion
  ADD COLUMN IF NOT EXISTS cambio_id uuid NOT NULL DEFAULT gen_random_uuid();
--> statement-breakpoint
-- De 0041. Todo cambio estrena id, aunque el estado sea el mismo; quien marca sin señal trae el suyo.
CREATE OR REPLACE FUNCTION public.anotar_cuando_se_marco() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
BEGIN
  NEW.marcada_en := now();
  IF TG_OP = 'UPDATE' AND NEW.cambio_id = OLD.cambio_id THEN
    NEW.cambio_id := gen_random_uuid();
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
GRANT INSERT (cambio_id), UPDATE (cambio_id) ON public.estados_habitacion TO gesthor_app;
