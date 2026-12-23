-- Orden y pagos del plan que contrata una empresa (#75, ADR-0021). La orden guarda lo que se cobró y por qué: la
-- oferta publicada, el plan, las sedes declaradas y el total que calculó el núcleo. Nada de eso cambia después; un
-- pago solo avanza y ninguno se borra. Quién contrata ya está en la empresa: aquí no se repite.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.ordenes_plan (
  empresa_id uuid NOT NULL REFERENCES public.empresas (empresa_id),
  -- Lo crea el navegador: reintentar el mismo pedido no crea otra orden.
  id uuid NOT NULL,
  oferta_numero integer NOT NULL CHECK (oferta_numero > 0),
  plan_id uuid NOT NULL,
  -- El IVA y las dependencias salen del catálogo, que se versiona aparte de la oferta.
  catalogo_version text NOT NULL CHECK (catalogo_version ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  subtotal numeric(18,2) NOT NULL CHECK (subtotal > 0),
  iva numeric(18,2) NOT NULL CHECK (iva >= 0),
  total numeric(18,2) GENERATED ALWAYS AS (subtotal + iva) STORED,
  estado text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'pagada', 'anulada')),
  creada_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (empresa_id, id),
  FOREIGN KEY (oferta_numero, plan_id) REFERENCES plataforma.oferta_planes (numero, plan_id)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.orden_plan_sedes (
  empresa_id uuid NOT NULL,
  orden_id uuid NOT NULL,
  -- Posición en el plan, desde 1: son las sedes que se declararon al armarlo, no las registradas.
  numero smallint NOT NULL CHECK (numero BETWEEN 1 AND 200),
  habitaciones smallint NOT NULL CHECK (habitaciones BETWEEN 1 AND 5000),
  modulos text[] NOT NULL CHECK (cardinality(modulos) <= 60 AND array_position(modulos, NULL) IS NULL
    AND length(array_to_string(modulos, '')) <= 3600),
  PRIMARY KEY (empresa_id, orden_id, numero),
  FOREIGN KEY (empresa_id, orden_id) REFERENCES public.ordenes_plan (empresa_id, id)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.pagos_plan (
  empresa_id uuid NOT NULL,
  -- La que ve la pasarela. Es al azar: no dice de qué empresa es.
  referencia text NOT NULL CHECK (referencia ~ '^gta-[0-9a-f]{32}$'),
  orden_id uuid NOT NULL,
  -- Lo pagado con llaves de prueba no movió dinero: nunca activa nada (#82).
  modo text NOT NULL CHECK (modo IN ('prueba', 'real')),
  estado text NOT NULL DEFAULT 'creado'
    CHECK (estado IN ('creado', 'pendiente', 'rechazado', 'aprobado', 'anulado')),
  transaccion_id text CHECK (transaccion_id ~ '^[A-Za-z0-9_-]{1,64}$'),
  creado_en timestamptz NOT NULL,
  vence_en timestamptz NOT NULL,
  PRIMARY KEY (empresa_id, referencia),
  FOREIGN KEY (empresa_id, orden_id) REFERENCES public.ordenes_plan (empresa_id, id),
  CONSTRAINT pagos_plan_transaccion UNIQUE (empresa_id, transaccion_id),
  CONSTRAINT pagos_plan_vigencia CHECK (vence_en > creado_en),
  CONSTRAINT pagos_plan_con_transaccion CHECK ((estado = 'creado') = (transaccion_id IS NULL))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS pagos_plan_por_orden ON public.pagos_plan (empresa_id, orden_id, creado_en DESC);
--> statement-breakpoint
CREATE OR REPLACE FUNCTION plataforma.cobro_inmutable() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog
  AS $$
DECLARE
  estados text[] := ARRAY['creado', 'pendiente', 'rechazado', 'aprobado', 'anulado'];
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
    IF (to_jsonb(NEW) - 'estado' - 'total') IS DISTINCT FROM (to_jsonb(OLD) - 'estado' - 'total')
       OR (OLD.estado, NEW.estado) NOT IN (('pendiente', 'pagada'), ('pagada', 'anulada')) THEN
      RAISE EXCEPTION 'cobros: la orden no cambia así' USING ERRCODE = '42501';
    END IF;
    IF NEW.estado = 'pagada' AND NOT EXISTS (
      SELECT 1 FROM public.pagos_plan p
       WHERE p.empresa_id = NEW.empresa_id AND p.orden_id = NEW.id AND p.estado = 'aprobado') THEN
      RAISE EXCEPTION 'cobros: sin un pago aprobado la orden no queda pagada' USING ERRCODE = '42501';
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
REVOKE EXECUTE ON FUNCTION plataforma.cobro_inmutable() FROM PUBLIC;
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['ordenes_plan', 'orden_plan_sedes', 'pagos_plan'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS cobro_inmutable ON public.%I', t);
    EXECUTE format('CREATE TRIGGER cobro_inmutable BEFORE UPDATE OR DELETE ON public.%I FOR EACH ROW '
      'EXECUTE FUNCTION plataforma.cobro_inmutable()', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ALWAYS TRIGGER cobro_inmutable', t);
    EXECUTE format('DROP TRIGGER IF EXISTS cobro_sin_vaciar ON public.%I', t);
    EXECUTE format('CREATE TRIGGER cobro_sin_vaciar BEFORE TRUNCATE ON public.%I '
      'EXECUTE FUNCTION plataforma.cobro_inmutable()', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ALWAYS TRIGGER cobro_sin_vaciar', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS aislamiento ON public.%I', t);
    EXECUTE format('CREATE POLICY aislamiento ON public.%I FOR ALL TO gesthor_app, gesthor_worker, gesthor_lectura '
      'USING (empresa_id = public.app_empresa_id()) WITH CHECK (empresa_id = public.app_empresa_id())', t);
  END LOOP;
END
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS sede_antes_de_pagar ON public.orden_plan_sedes;
--> statement-breakpoint
CREATE TRIGGER sede_antes_de_pagar BEFORE INSERT ON public.orden_plan_sedes
  FOR EACH ROW EXECUTE FUNCTION plataforma.cobro_inmutable();
--> statement-breakpoint
ALTER TABLE public.orden_plan_sedes ENABLE ALWAYS TRIGGER sede_antes_de_pagar;
--> statement-breakpoint
-- El estado y las fechas de la orden los pone la base: nadie inserta una ya pagada.
GRANT SELECT ON public.ordenes_plan, public.orden_plan_sedes, public.pagos_plan TO gesthor_app;
--> statement-breakpoint
GRANT INSERT (empresa_id, id, oferta_numero, plan_id, catalogo_version, subtotal, iva), UPDATE (estado)
  ON public.ordenes_plan TO gesthor_app;
--> statement-breakpoint
GRANT INSERT ON public.orden_plan_sedes TO gesthor_app;
--> statement-breakpoint
GRANT INSERT (empresa_id, referencia, orden_id, modo, creado_en, vence_en), UPDATE (estado, transaccion_id)
  ON public.pagos_plan TO gesthor_app;
