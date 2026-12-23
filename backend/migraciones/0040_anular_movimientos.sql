-- Anular un consumo o un pago (#87, ADR-0024): otro renglón del mismo tipo, con el monto en contra y su motivo. La API
-- anterior lo suma bien sin conocerlo: por eso no es un tipo nuevo.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
-- NULL: es un renglón original.
ALTER TABLE public.movimientos_folio
  ADD COLUMN IF NOT EXISTS anula_id uuid,
  ADD COLUMN IF NOT EXISTS motivo text;
--> statement-breakpoint
ALTER TABLE public.movimientos_folio
  DROP CONSTRAINT IF EXISTS movimientos_folio_monto,
  DROP CONSTRAINT IF EXISTS movimientos_folio_inverso,
  DROP CONSTRAINT IF EXISTS movimientos_folio_motivo,
  DROP CONSTRAINT IF EXISTS movimientos_folio_anula,
  DROP CONSTRAINT IF EXISTS movimientos_folio_una_anulacion,
  -- abs('NaN') es NaN, mayor que todo: también se rechaza.
  ADD CONSTRAINT movimientos_folio_monto CHECK (monto = trunc(monto)
    AND abs(monto) BETWEEN 1 AND CASE tipo WHEN 'consumo' THEN 100000000 ELSE 1000000000000 END),
  -- Negativo, con motivo y con original: los tres o ninguno.
  ADD CONSTRAINT movimientos_folio_inverso CHECK (
    (anula_id IS NULL) = (monto > 0) AND (anula_id IS NULL) = (motivo IS NULL)),
  ADD CONSTRAINT movimientos_folio_motivo CHECK (
    motivo IN ('repetido', 'valor-equivocado', 'otra-cuenta', 'no-recibido')
    OR (motivo = 'medio-equivocado' AND tipo = 'pago')),
  ADD CONSTRAINT movimientos_folio_anula FOREIGN KEY (empresa_id, sede_id, reserva_id, anula_id)
    REFERENCES public.movimientos_folio (empresa_id, sede_id, reserva_id, id),
  -- Una sola vez. Los originales no chocan: NULL nunca es igual a NULL.
  ADD CONSTRAINT movimientos_folio_una_anulacion UNIQUE (empresa_id, anula_id);
--> statement-breakpoint
-- Lo que una llave no puede decir: el inverso copia al original completo, y una anulación no se anula. El original no
-- cambia nunca, así que basta mirarlo al insertar. Con RLS: si no se ve desde esta sede, no se anula.
CREATE OR REPLACE FUNCTION public.anulacion_copia_al_original() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.movimientos_folio o
     WHERE o.empresa_id = NEW.empresa_id AND o.id = NEW.anula_id
       AND o.sede_id = NEW.sede_id AND o.reserva_id = NEW.reserva_id
       AND o.anula_id IS NULL AND o.tipo = NEW.tipo AND o.monto = -NEW.monto
       AND o.concepto IS NOT DISTINCT FROM NEW.concepto AND o.medio IS NOT DISTINCT FROM NEW.medio) THEN
    RAISE EXCEPTION 'movimientos_folio: la anulación no corresponde al original'
      USING ERRCODE = '23514', CONSTRAINT = 'anulacion_copia_al_original';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.anulacion_copia_al_original() FROM PUBLIC;
--> statement-breakpoint
DROP TRIGGER IF EXISTS anulacion_copia_al_original ON public.movimientos_folio;
--> statement-breakpoint
CREATE TRIGGER anulacion_copia_al_original BEFORE INSERT ON public.movimientos_folio
  FOR EACH ROW WHEN (NEW.anula_id IS NOT NULL) EXECUTE FUNCTION public.anulacion_copia_al_original();
--> statement-breakpoint
-- La lectura ya la da el permiso de la tabla. Sin UPDATE ni DELETE: una anulación tampoco se toca.
GRANT INSERT (anula_id, motivo) ON public.movimientos_folio TO gesthor_app;
