-- La cuenta de cada reserva (#86, ADR-0024): consumos y pagos. Las noches siguen en noches_reserva, el cobro por
-- cancelar en cancelaciones y el saldo se calcula. Nada se edita ni se borra. La API anterior no la conoce.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.movimientos_folio (
  empresa_id uuid NOT NULL,
  sede_id uuid NOT NULL,
  -- Lo genera la app: un reintento no cobra dos veces.
  id uuid NOT NULL,
  reserva_id uuid NOT NULL,
  tipo text NOT NULL,
  -- Con impuestos, en pesos enteros.
  monto numeric(18,2) NOT NULL,
  concepto text,
  medio text,
  -- La hora de la base: la API no tiene permiso para ponerla.
  registrado_en timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (empresa_id, id),
  -- Sirve para leer una cuenta y para que una anulación (#87) solo apunte a la misma.
  CONSTRAINT movimientos_folio_de_reserva UNIQUE (empresa_id, sede_id, reserva_id, id),
  CONSTRAINT movimientos_folio_reserva FOREIGN KEY (empresa_id, sede_id, reserva_id)
    REFERENCES public.reservas (empresa_id, sede_id, id),
  CONSTRAINT movimientos_folio_clase CHECK (
    (tipo = 'consumo' AND concepto IS NOT NULL AND medio IS NULL)
    OR (tipo = 'pago' AND medio IS NOT NULL AND concepto IS NULL)),
  CONSTRAINT movimientos_folio_medio CHECK (medio IN ('efectivo', 'tarjeta', 'nequi', 'transferencia')),
  CONSTRAINT movimientos_folio_concepto CHECK (char_length(concepto) BETWEEN 2 AND 80),
  CONSTRAINT movimientos_folio_monto CHECK (monto = trunc(monto)
    AND monto BETWEEN 1 AND CASE tipo WHEN 'consumo' THEN 100000000 ELSE 1000000000000 END)
);
--> statement-breakpoint
ALTER TABLE public.movimientos_folio ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.movimientos_folio FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS aislamiento ON public.movimientos_folio;
--> statement-breakpoint
CREATE POLICY aislamiento ON public.movimientos_folio FOR ALL
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (empresa_id = public.app_empresa_id() AND sede_id = ANY (public.app_sedes()))
  WITH CHECK (empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id());
--> statement-breakpoint
GRANT SELECT, INSERT (empresa_id, sede_id, id, reserva_id, tipo, monto, concepto, medio)
  ON public.movimientos_folio TO gesthor_app;
