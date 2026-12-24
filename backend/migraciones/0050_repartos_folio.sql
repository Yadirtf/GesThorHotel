-- Dividir la cuenta de una reserva (#96, ADR-0028). Se guarda cómo se reparte cada cargo, no cuánto le toca a cada
-- cuenta: eso se calcula. La API anterior no lo conoce y sigue anotando todo en la cuenta 1.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
-- La cuenta que recibe el pago. La de un consumo la dice su reparto.
ALTER TABLE public.movimientos_folio
  ADD COLUMN IF NOT EXISTS cuenta smallint NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE public.movimientos_folio
  DROP CONSTRAINT IF EXISTS movimientos_folio_cuenta,
  ADD CONSTRAINT movimientos_folio_cuenta CHECK (cuenta = 1 OR (tipo = 'pago' AND cuenta BETWEEN 2 AND 5));
--> statement-breakpoint
GRANT INSERT (cuenta) ON public.movimientos_folio TO gesthor_app;
--> statement-breakpoint
-- Igual que en la 0040, y además la anulación toma la cuenta del original: la API anterior no la manda.
CREATE OR REPLACE FUNCTION public.anulacion_copia_al_original() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE
  cuenta_original smallint;
BEGIN
  SELECT o.cuenta INTO cuenta_original FROM public.movimientos_folio o
   WHERE o.empresa_id = NEW.empresa_id AND o.id = NEW.anula_id
     AND o.sede_id = NEW.sede_id AND o.reserva_id = NEW.reserva_id
     AND o.anula_id IS NULL AND o.tipo = NEW.tipo AND o.monto = -NEW.monto
     AND o.concepto IS NOT DISTINCT FROM NEW.concepto AND o.medio IS NOT DISTINCT FROM NEW.medio;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'movimientos_folio: la anulación no corresponde al original'
      USING ERRCODE = '23514', CONSTRAINT = 'anulacion_copia_al_original';
  END IF;
  NEW.cuenta := cuenta_original;
  RETURN NEW;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.anulacion_copia_al_original() FROM PUBLIC;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.repartos_folio (
  empresa_id uuid NOT NULL,
  sede_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  reserva_id uuid NOT NULL,
  -- Sube una por cada vez que se divide la cuenta. De cada cargo manda la mayor.
  version smallint NOT NULL,
  -- NULL: el hospedaje, o el cobro por cancelar.
  consumo_id uuid,
  -- Qué porcentaje paga cada cuenta, de la 1 a la 5.
  porcentajes smallint[] NOT NULL,
  PRIMARY KEY (empresa_id, id),
  CONSTRAINT repartos_folio_una_vez
    UNIQUE NULLS NOT DISTINCT (empresa_id, sede_id, reserva_id, consumo_id, version),
  CONSTRAINT repartos_folio_reserva FOREIGN KEY (empresa_id, sede_id, reserva_id)
    REFERENCES public.reservas (empresa_id, sede_id, id),
  CONSTRAINT repartos_folio_consumo FOREIGN KEY (empresa_id, sede_id, reserva_id, consumo_id)
    REFERENCES public.movimientos_folio (empresa_id, sede_id, reserva_id, id),
  CONSTRAINT repartos_folio_version CHECK (version BETWEEN 1 AND 200),
  CONSTRAINT repartos_folio_porcentajes CHECK (
    array_ndims(porcentajes) = 1 AND array_lower(porcentajes, 1) = 1 AND cardinality(porcentajes) = 5
    AND array_position(porcentajes, NULL) IS NULL AND 0 <= ALL (porcentajes) AND 100 >= ALL (porcentajes)
    AND porcentajes[1] + porcentajes[2] + porcentajes[3] + porcentajes[4] + porcentajes[5] = 100)
);
--> statement-breakpoint
ALTER TABLE public.repartos_folio ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.repartos_folio FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS aislamiento ON public.repartos_folio;
--> statement-breakpoint
CREATE POLICY aislamiento ON public.repartos_folio FOR ALL
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (empresa_id = public.app_empresa_id() AND sede_id = ANY (public.app_sedes()))
  WITH CHECK (empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id());
--> statement-breakpoint
-- Sin UPDATE ni DELETE. Quién lo repartió y cuándo queda en la actividad.
GRANT SELECT, INSERT (empresa_id, sede_id, reserva_id, version, consumo_id, porcentajes)
  ON public.repartos_folio TO gesthor_app;
