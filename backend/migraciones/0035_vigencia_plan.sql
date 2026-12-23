-- Hasta cuándo vale lo pagado y en qué sedes (#82, ADR-0021). No hay tabla de suscripciones: el plan de un hotel es su
-- orden pagada con vigencia.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
-- vigente_hasta es exclusivo. NULL: sin pagar, pagada en modo de prueba, o cobrada cuando ya había un plan.
ALTER TABLE public.ordenes_plan
  ADD COLUMN IF NOT EXISTS vigente_desde date,
  ADD COLUMN IF NOT EXISTS vigente_hasta date;
--> statement-breakpoint
ALTER TABLE public.ordenes_plan
  ADD CONSTRAINT ordenes_plan_vigencia CHECK (
    (vigente_desde IS NULL) = (vigente_hasta IS NULL) AND vigente_hasta > vigente_desde
    -- Un pago cubre un mes.
    AND vigente_hasta <= vigente_desde + 31
    AND (vigente_desde IS NULL OR estado <> 'pendiente')),
  -- Un hotel tiene un solo plan a la vez.
  ADD CONSTRAINT ordenes_plan_un_periodo EXCLUDE USING gist (
    empresa_id WITH =, daterange(vigente_desde, vigente_hasta) WITH &&)
    WHERE (estado = 'pagada' AND vigente_desde IS NOT NULL);
--> statement-breakpoint
-- NULL solo en las órdenes de antes de #82, que ya no se pueden pagar.
ALTER TABLE public.orden_plan_sedes ADD COLUMN IF NOT EXISTS sede_id uuid;
--> statement-breakpoint
ALTER TABLE public.orden_plan_sedes
  ADD CONSTRAINT orden_plan_sedes_sede FOREIGN KEY (empresa_id, sede_id) REFERENCES public.sedes (empresa_id, id),
  ADD CONSTRAINT orden_plan_sedes_una_vez UNIQUE (empresa_id, orden_id, sede_id);
--> statement-breakpoint
CREATE OR REPLACE FUNCTION plataforma.cobro_inmutable() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog
  AS $$
DECLARE
  estados text[] := ARRAY['creado', 'pendiente', 'rechazado', 'aprobado', 'anulado'];
  cambian text[] := ARRAY['estado', 'total', 'vigente_desde', 'vigente_hasta'];
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NOT EXISTS (SELECT 1 FROM public.ordenes_plan o
                    WHERE o.empresa_id = NEW.empresa_id AND o.id = NEW.orden_id AND o.estado = 'pendiente')
       OR EXISTS (SELECT 1 FROM public.pagos_plan p
                   WHERE p.empresa_id = NEW.empresa_id AND p.orden_id = NEW.orden_id) THEN
      RAISE EXCEPTION 'cobros: a una orden que ya se empezó a pagar no se le agregan sedes' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;
  IF TG_OP <> 'UPDATE' THEN
    RAISE EXCEPTION 'cobros: una orden o un pago no se borra' USING ERRCODE = '42501';
  END IF;
  IF TG_TABLE_NAME = 'ordenes_plan' THEN
    -- El total lo vuelve a calcular la base después de este disparador: todavía llega vacío.
    IF (to_jsonb(NEW) - cambian) IS DISTINCT FROM (to_jsonb(OLD) - cambian)
       OR (OLD.estado, NEW.estado) NOT IN (('pendiente', 'pagada'), ('pagada', 'anulada')) THEN
      RAISE EXCEPTION 'cobros: la orden no cambia así' USING ERRCODE = '42501';
    END IF;
    IF NEW.estado = 'pagada' AND NOT EXISTS (
      SELECT 1 FROM public.pagos_plan p
       WHERE p.empresa_id = NEW.empresa_id AND p.orden_id = NEW.id AND p.estado = 'aprobado') THEN
      RAISE EXCEPTION 'cobros: sin un pago aprobado la orden no queda pagada' USING ERRCODE = '42501';
    END IF;
    -- Las fechas se ponen una vez, al quedar pagada, y solo si se movió dinero de verdad.
    IF (NEW.vigente_desde, NEW.vigente_hasta) IS DISTINCT FROM (OLD.vigente_desde, OLD.vigente_hasta)
       AND NOT (NEW.estado = 'pagada' AND OLD.vigente_desde IS NULL AND EXISTS (
         SELECT 1 FROM public.pagos_plan p
          WHERE p.empresa_id = NEW.empresa_id AND p.orden_id = NEW.id AND p.estado = 'aprobado' AND p.modo = 'real')) THEN
      RAISE EXCEPTION 'cobros: la vigencia sale de un pago real y no cambia' USING ERRCODE = '42501';
    END IF;
  ELSIF TG_TABLE_NAME = 'pagos_plan' THEN
    IF (to_jsonb(NEW) - 'estado' - 'transaccion_id') IS DISTINCT FROM (to_jsonb(OLD) - 'estado' - 'transaccion_id')
       OR array_position(estados, NEW.estado) <= array_position(estados, OLD.estado)
       OR (OLD.estado = 'aprobado' AND NEW.transaccion_id IS DISTINCT FROM OLD.transaccion_id) THEN
      RAISE EXCEPTION 'cobros: el pago solo avanza' USING ERRCODE = '42501';
    END IF;
  ELSE
    RAISE EXCEPTION 'cobros: lo contratado no cambia' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
GRANT UPDATE (vigente_desde, vigente_hasta) ON public.ordenes_plan TO gesthor_app;

--> statement-breakpoint
-- La devolución de un pago corta solo lo que ese pago encendió: su corte dice cuál es. Los demás siguen sin pago.
ALTER TABLE public.movimientos_derecho DROP CONSTRAINT IF EXISTS movimientos_derecho_pago;
--> statement-breakpoint
ALTER TABLE public.movimientos_derecho ADD CONSTRAINT movimientos_derecho_pago
  CHECK (CASE WHEN tipo = 'otorgar' THEN (origen = 'suscripcion') = (pago_ref IS NOT NULL)
              ELSE origen = 'suscripcion' OR pago_ref IS NULL END) NOT VALID;
--> statement-breakpoint
ALTER TABLE public.movimientos_derecho VALIDATE CONSTRAINT movimientos_derecho_pago;
--> statement-breakpoint
-- Cada pago enciende y corta un módulo en una sede una sola vez.
DROP INDEX IF EXISTS public.movimientos_derecho_pago_unico;
--> statement-breakpoint
CREATE UNIQUE INDEX movimientos_derecho_pago_unico
  ON public.movimientos_derecho (empresa_id, pago_ref, sede_id, modulo, tipo) WHERE pago_ref IS NOT NULL;
