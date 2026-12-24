-- Devolver dinero al huésped (#236, ADR-0029): un pago con el monto en contra que no anula a nadie. La API anterior lo
-- suma bien sin conocerlo: por eso no es un tipo nuevo.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE public.movimientos_folio
  DROP CONSTRAINT IF EXISTS movimientos_folio_inverso,
  -- Con motivo y con original, o sin ninguno. Un consumo en contra siempre anula a otro.
  ADD CONSTRAINT movimientos_folio_inverso CHECK (
    (anula_id IS NULL) = (motivo IS NULL)
    AND (tipo = 'pago' OR (anula_id IS NULL) = (monto > 0)));
