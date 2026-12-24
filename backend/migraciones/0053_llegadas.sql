-- Check-in (#98, ADR-0031): quién llegó y desde qué noche ocupa la habitación. Solo se agrega: deshacer una llegada la
-- deja anotada y la estadía deja de señalarla. La API anterior sigue funcionando: no usa nada de esto.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
LOCK TABLE public.estadias IN ACCESS EXCLUSIVE MODE;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.llegadas (
  empresa_id uuid NOT NULL,
  sede_id uuid NOT NULL,
  -- Lo genera la app: un reintento no registra dos.
  id uuid NOT NULL,
  reserva_id uuid NOT NULL,
  -- NULL: no autorizó el uso de sus datos (ADR-0015).
  huesped_id uuid,
  -- La primera noche que durmió ahí: puede llegar después del día de entrada.
  primera_noche date NOT NULL,
  -- La pone la base: la API no tiene permiso para escribirla.
  registrada_en timestamptz(3) NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (empresa_id, id),
  CONSTRAINT llegadas_de_reserva UNIQUE (empresa_id, sede_id, reserva_id, id),
  CONSTRAINT llegadas_reserva FOREIGN KEY (empresa_id, sede_id, reserva_id)
    REFERENCES public.reservas (empresa_id, sede_id, id),
  CONSTRAINT llegadas_huesped FOREIGN KEY (empresa_id, huesped_id)
    REFERENCES public.huespedes (empresa_id, id),
  CONSTRAINT llegadas_primera_noche CHECK (primera_noche BETWEEN DATE '2020-01-01' AND DATE '2101-01-01')
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS llegadas_por_huesped ON public.llegadas (empresa_id, huesped_id)
  WHERE huesped_id IS NOT NULL;
--> statement-breakpoint
ALTER TABLE public.llegadas ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.llegadas FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS aislamiento ON public.llegadas;
--> statement-breakpoint
CREATE POLICY aislamiento ON public.llegadas FOR ALL
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (empresa_id = public.app_empresa_id() AND sede_id = ANY (public.app_sedes()))
  WITH CHECK (empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id());
--> statement-breakpoint
DROP POLICY IF EXISTS cambiar_en_sede_activa ON public.llegadas;
--> statement-breakpoint
CREATE POLICY cambiar_en_sede_activa ON public.llegadas AS RESTRICTIVE FOR UPDATE
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (sede_id = public.app_sede_id());
--> statement-breakpoint
DROP POLICY IF EXISTS completar_una_vez ON public.llegadas;
--> statement-breakpoint
-- Quien llegó sin dar sus datos puede darlos después; lo ya anotado no se cambia.
CREATE POLICY completar_una_vez ON public.llegadas AS RESTRICTIVE FOR UPDATE
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (huesped_id IS NULL) WITH CHECK (true);
--> statement-breakpoint
GRANT SELECT, INSERT (empresa_id, sede_id, id, reserva_id, huesped_id, primera_noche), UPDATE (huesped_id)
  ON public.llegadas TO gesthor_app;
--> statement-breakpoint
-- La vigente; NULL: no ha llegado, o se deshizo.
ALTER TABLE public.estadias ADD COLUMN IF NOT EXISTS llegada_id uuid;
--> statement-breakpoint
ALTER TABLE public.estadias
  DROP CONSTRAINT IF EXISTS estadias_llegada,
  DROP CONSTRAINT IF EXISTS estadias_llego_o_se_solto,
  ADD CONSTRAINT estadias_llegada FOREIGN KEY (empresa_id, sede_id, reserva_id, llegada_id)
    REFERENCES public.llegadas (empresa_id, sede_id, reserva_id, id),
  ADD CONSTRAINT estadias_llego_o_se_solto CHECK (llegada_id IS NULL OR liberada_por IS NULL);
--> statement-breakpoint
GRANT UPDATE (llegada_id) ON public.estadias TO gesthor_app;
--> statement-breakpoint
-- Con el huésped adentro solo se alarga. Cambiar de habitación es de #103 y salir antes, de #102.
CREATE OR REPLACE FUNCTION public.estadia_con_llegada() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
BEGIN
  IF NEW.llegada_id IS NOT NULL AND (NEW.llegada_id <> OLD.llegada_id
      OR NEW.habitacion_id <> OLD.habitacion_id OR NEW.entrada <> OLD.entrada OR NEW.salida < OLD.salida) THEN
    RAISE EXCEPTION 'estadias: ya llegó, solo se alarga'
      USING ERRCODE = '23514', CONSTRAINT = 'estadia_con_llegada';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.estadia_con_llegada() FROM PUBLIC;
--> statement-breakpoint
DROP TRIGGER IF EXISTS estadia_con_llegada ON public.estadias;
--> statement-breakpoint
CREATE TRIGGER estadia_con_llegada BEFORE UPDATE OF habitacion_id, entrada, salida, llegada_id ON public.estadias
  FOR EACH ROW WHEN (OLD.llegada_id IS NOT NULL)
  EXECUTE FUNCTION public.estadia_con_llegada();
