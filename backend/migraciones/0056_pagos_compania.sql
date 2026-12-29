-- Lo que una empresa le paga al hotel (#101, ADR-0034). Entra a la caja de quien lo recibe, o es una retención, que baja la
-- deuda sin que entre dinero. Solo se agrega. La API anterior no la conoce: primero sale la que la suma, después la que la escribe.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.pagos_compania (
  empresa_id uuid NOT NULL,
  -- Cada sede cobra lo suyo.
  sede_id uuid NOT NULL,
  -- Lo genera la app: un reintento no lo anota dos veces.
  id uuid NOT NULL,
  compania_id uuid NOT NULL,
  -- En pesos enteros. Negativo: anula a otro.
  monto numeric(18,2) NOT NULL,
  -- Por dónde entró el dinero; o, si no entró, qué impuesto retuvo la empresa. Siempre uno de los dos.
  medio text,
  retencion text,
  -- La caja que lo recibió. La pone la base: la API no tiene permiso para escribirla.
  turno_id uuid,
  -- También los pone la base.
  registrado_en timestamptz(3) NOT NULL DEFAULT clock_timestamp(),
  registrado_por uuid NOT NULL DEFAULT nullif(current_setting('app.usuario_id', true), '')::uuid,
  anula_id uuid,
  motivo text,
  PRIMARY KEY (empresa_id, id),
  CONSTRAINT pagos_compania_de_empresa UNIQUE (empresa_id, sede_id, compania_id, id),
  CONSTRAINT pagos_compania_una_anulacion UNIQUE (empresa_id, anula_id),
  CONSTRAINT pagos_compania_sede FOREIGN KEY (empresa_id, sede_id) REFERENCES public.sedes (empresa_id, id),
  CONSTRAINT pagos_compania_compania FOREIGN KEY (empresa_id, compania_id)
    REFERENCES public.companias (empresa_id, id),
  CONSTRAINT pagos_compania_turno FOREIGN KEY (empresa_id, sede_id, turno_id)
    REFERENCES public.turnos_caja (empresa_id, sede_id, id),
  CONSTRAINT pagos_compania_registrado_por FOREIGN KEY (empresa_id, registrado_por)
    REFERENCES public.miembros (empresa_id, cuenta_id),
  CONSTRAINT pagos_compania_anula FOREIGN KEY (empresa_id, sede_id, compania_id, anula_id)
    REFERENCES public.pagos_compania (empresa_id, sede_id, compania_id, id),
  CONSTRAINT pagos_compania_monto CHECK (monto = trunc(monto) AND abs(monto) BETWEEN 1 AND 1000000000000),
  CONSTRAINT pagos_compania_clase CHECK (num_nonnulls(medio, retencion) = 1),
  CONSTRAINT pagos_compania_medio CHECK (medio IN ('efectivo', 'tarjeta', 'nequi', 'transferencia')),
  CONSTRAINT pagos_compania_retencion CHECK (retencion IN ('retefuente', 'reteica', 'reteiva')),
  CONSTRAINT pagos_compania_en_caja CHECK ((turno_id IS NULL) = (medio IS NULL)),
  CONSTRAINT pagos_compania_inverso CHECK (
    (anula_id IS NULL) = (monto > 0) AND (anula_id IS NULL) = (motivo IS NULL)),
  CONSTRAINT pagos_compania_motivo CHECK (
    motivo IN ('valor-equivocado', 'repetido', 'empresa-equivocada', 'no-recibido')
    OR (motivo = 'medio-equivocado' AND medio IS NOT NULL)
    OR (motivo = 'impuesto-equivocado' AND retencion IS NOT NULL))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS pagos_compania_por_compania
  ON public.pagos_compania (empresa_id, compania_id, registrado_en DESC, id DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS pagos_compania_por_turno
  ON public.pagos_compania (empresa_id, sede_id, turno_id) WHERE turno_id IS NOT NULL;
--> statement-breakpoint
ALTER TABLE public.pagos_compania ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.pagos_compania FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS aislamiento ON public.pagos_compania;
--> statement-breakpoint
CREATE POLICY aislamiento ON public.pagos_compania FOR ALL
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (empresa_id = public.app_empresa_id() AND sede_id = ANY (public.app_sedes()))
  WITH CHECK (empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id());
--> statement-breakpoint
-- Sin UPDATE ni DELETE.
GRANT SELECT, INSERT (empresa_id, sede_id, id, compania_id, monto, medio, retencion, anula_id, motivo)
  ON public.pagos_compania TO gesthor_app;
--> statement-breakpoint
-- La única definición de lo que debe una empresa: todo lo que la suma lee de aquí. RLS de quien pregunta.
CREATE OR REPLACE VIEW public.deudas_compania WITH (security_invoker = true) AS
  SELECT t.empresa_id, t.sede_id, t.compania_id, t.monto AS valor FROM public.traslados_folio t
  UNION ALL
  SELECT p.empresa_id, p.sede_id, p.compania_id, -p.monto FROM public.pagos_compania p;
--> statement-breakpoint
GRANT SELECT ON public.deudas_compania TO gesthor_app;
--> statement-breakpoint
-- Un pago entra a la caja abierta de quien lo recibe. Su anulación copia al original y va a su misma caja, aunque ya cerró.
CREATE OR REPLACE FUNCTION public.pago_de_compania_en_su_caja() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
BEGIN
  IF NEW.anula_id IS NOT NULL THEN
    SELECT o.medio, o.retencion, o.turno_id INTO NEW.medio, NEW.retencion, NEW.turno_id
      FROM public.pagos_compania o
     WHERE o.empresa_id = NEW.empresa_id AND o.sede_id = NEW.sede_id AND o.compania_id = NEW.compania_id
       AND o.id = NEW.anula_id AND o.anula_id IS NULL AND o.monto = -NEW.monto;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'pagos_compania: la anulación no corresponde al original'
        USING ERRCODE = '23514', CONSTRAINT = 'pago_de_compania_en_su_caja';
    END IF;
  ELSIF NEW.medio IS NOT NULL THEN
    SELECT t.id INTO NEW.turno_id FROM public.turnos_caja t
     WHERE t.empresa_id = NEW.empresa_id AND t.sede_id = NEW.sede_id AND t.cerrado_en IS NULL
       AND t.abierto_por = nullif(current_setting('app.usuario_id', true), '')::uuid
       FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'pagos_compania: quien lo recibe no tiene su caja abierta'
        USING ERRCODE = '23503', CONSTRAINT = 'pagos_compania_sin_caja';
    END IF;
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.pago_de_compania_en_su_caja() FROM PUBLIC;
--> statement-breakpoint
DROP TRIGGER IF EXISTS pago_de_compania_en_su_caja ON public.pagos_compania;
--> statement-breakpoint
CREATE TRIGGER pago_de_compania_en_su_caja BEFORE INSERT ON public.pagos_compania
  FOR EACH ROW EXECUTE FUNCTION public.pago_de_compania_en_su_caja();
--> statement-breakpoint
-- En ninguna sede queda saldo a favor de la empresa, ni debe una archivada, ni a una sede apagada. Bloquea la empresa antes de sumar.
-- Suma mirando su sede aunque el contexto no la traiga, y no acepta una foto vieja: con ella no vería lo que otro acaba de pagar.
CREATE OR REPLACE FUNCTION public.deuda_de_compania_valida() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE
  previas text := coalesce(current_setting('app.sedes', true), '');
  esta_archivada boolean;
  debe numeric;
  pasado numeric;
  retenido numeric;
BEGIN
  IF current_setting('transaction_isolation') <> 'read committed' THEN
    RAISE EXCEPTION 'companias: la deuda solo cambia en read committed' USING ERRCODE = '25001';
  END IF;
  SELECT c.archivada INTO esta_archivada FROM public.companias c
   WHERE c.empresa_id = NEW.empresa_id AND c.id = NEW.compania_id FOR NO KEY UPDATE;
  PERFORM set_config('app.sedes', NEW.sede_id::text, true);
  SELECT coalesce(sum(d.valor), 0) INTO debe FROM public.deudas_compania d
   WHERE d.empresa_id = NEW.empresa_id AND d.sede_id = NEW.sede_id AND d.compania_id = NEW.compania_id;
  SELECT coalesce(sum(t.monto), 0) INTO pasado FROM public.traslados_folio t
   WHERE t.empresa_id = NEW.empresa_id AND t.sede_id = NEW.sede_id AND t.compania_id = NEW.compania_id;
  SELECT coalesce(sum(p.monto), 0) INTO retenido FROM public.pagos_compania p
   WHERE p.empresa_id = NEW.empresa_id AND p.sede_id = NEW.sede_id AND p.compania_id = NEW.compania_id
     AND p.retencion IS NOT NULL;
  PERFORM set_config('app.sedes', previas, true);
  IF debe < 0 THEN
    RAISE EXCEPTION 'companias: quedaría con saldo a favor en la sede'
      USING ERRCODE = '23503', CONSTRAINT = 'companias_saldo_a_favor';
  END IF;
  -- Al retener y al deshacer una cuenta ya retenida. Anular un pago o una retención nunca lo empeora.
  IF retenido * 100 > pasado * 15 AND (TG_TABLE_NAME = 'traslados_folio' OR NEW.monto > 0) THEN
    RAISE EXCEPTION 'companias: lo retenido pasaría del 15 %% de lo que se le ha pasado en la sede'
      USING ERRCODE = '23503', CONSTRAINT = 'companias_retencion_excesiva';
  END IF;
  IF esta_archivada AND debe > 0 THEN
    RAISE EXCEPTION 'companias: una archivada quedaría debiendo'
      USING ERRCODE = '23503', CONSTRAINT = 'companias_archivada_debe';
  END IF;
  -- Anular un pago vuelve a subir la deuda: se retiene la sede, para que no se apague a la vez.
  IF TG_TABLE_NAME = 'pagos_compania' AND NEW.monto < 0 AND debe > 0 THEN
    PERFORM 1 FROM public.sedes s
     WHERE s.empresa_id = NEW.empresa_id AND s.id = NEW.sede_id AND s.estado = 'activa' FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'pagos_compania: la sede está desactivada'
        USING ERRCODE = '23503', CONSTRAINT = 'pagos_compania_sede_inactiva';
    END IF;
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.deuda_de_compania_valida() FROM PUBLIC;
--> statement-breakpoint
DROP TRIGGER IF EXISTS deuda_de_compania_valida ON public.pagos_compania;
--> statement-breakpoint
CREATE TRIGGER deuda_de_compania_valida AFTER INSERT ON public.pagos_compania
  FOR EACH ROW EXECUTE FUNCTION public.deuda_de_compania_valida();
--> statement-breakpoint
-- Deshacer un traslado es lo único de esa tabla que baja la deuda.
DROP TRIGGER IF EXISTS deuda_de_compania_valida ON public.traslados_folio;
--> statement-breakpoint
CREATE TRIGGER deuda_de_compania_valida AFTER INSERT ON public.traslados_folio
  FOR EACH ROW WHEN (NEW.monto < 0) EXECUTE FUNCTION public.deuda_de_compania_valida();
--> statement-breakpoint
-- Las dos de 0055, ahora sobre la vista. compania_sin_deuda no cambia: pregunta a esta función.
CREATE OR REPLACE FUNCTION public.deuda_de_compania(p_compania uuid) RETURNS numeric
  LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE
  previas text := coalesce(current_setting('app.sedes', true), '');
  todas text;
  deuda numeric;
BEGIN
  SELECT string_agg(s.id::text, ',') INTO todas FROM public.sedes s WHERE s.empresa_id = public.app_empresa_id();
  PERFORM set_config('app.sedes', coalesce(todas, ''), true);
  SELECT coalesce(sum(d.valor), 0) INTO deuda FROM public.deudas_compania d
   WHERE d.empresa_id = public.app_empresa_id() AND d.compania_id = p_compania;
  PERFORM set_config('app.sedes', previas, true);
  RETURN deuda;
END
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.sede_sin_cuentas_por_cobrar() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE
  previas text := coalesce(current_setting('app.sedes', true), '');
  deben boolean;
BEGIN
  PERFORM set_config('app.sedes', NEW.id::text, true);
  SELECT EXISTS (SELECT 1 FROM public.deudas_compania d
                  WHERE d.empresa_id = NEW.empresa_id AND d.sede_id = NEW.id
                  GROUP BY d.compania_id HAVING sum(d.valor) <> 0) INTO deben;
  PERFORM set_config('app.sedes', previas, true);
  IF deben THEN
    RAISE EXCEPTION 'sedes: tiene cuentas por cobrar'
      USING ERRCODE = '23503', CONSTRAINT = 'sedes_con_cuentas_por_cobrar';
  END IF;
  RETURN NULL;
END
$$;
