-- Caja por turno (#97, ADR-0030): cada quien abre la suya con una base, cobra y la cierra contando por medio de pago. Lo
-- cerrado no se cambia. La API anterior no la conoce y sus pagos quedan igual de bien puestos: el turno lo pone la base.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.turnos_caja (
  empresa_id uuid NOT NULL,
  sede_id uuid NOT NULL,
  -- Lo genera la app: un reintento no abre dos cajas.
  id uuid NOT NULL,
  -- Quién responde por el dinero y la hora los pone la base: la API no tiene permiso para escribirlos.
  abierto_por uuid NOT NULL DEFAULT nullif(current_setting('app.usuario_id', true), '')::uuid,
  abierto_en timestamptz(3) NOT NULL DEFAULT clock_timestamp(),
  -- El efectivo con el que empieza, en pesos enteros.
  base numeric(18,2) NOT NULL,
  -- NULL: sigue abierta. Puede cerrarla otra persona.
  cerrado_por uuid,
  cerrado_en timestamptz(3),
  PRIMARY KEY (empresa_id, id),
  CONSTRAINT turnos_caja_de_sede UNIQUE (empresa_id, sede_id, id),
  CONSTRAINT turnos_caja_sede FOREIGN KEY (empresa_id, sede_id) REFERENCES public.sedes (empresa_id, id),
  CONSTRAINT turnos_caja_abierto_por FOREIGN KEY (empresa_id, abierto_por)
    REFERENCES public.miembros (empresa_id, cuenta_id),
  CONSTRAINT turnos_caja_cerrado_por FOREIGN KEY (empresa_id, cerrado_por)
    REFERENCES public.miembros (empresa_id, cuenta_id),
  CONSTRAINT turnos_caja_base CHECK (base = trunc(base) AND base BETWEEN 0 AND 100000000),
  CONSTRAINT turnos_caja_cierre CHECK ((cerrado_en IS NULL) = (cerrado_por IS NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS turnos_caja_una_abierta
  ON public.turnos_caja (empresa_id, sede_id, abierto_por) WHERE cerrado_en IS NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS turnos_caja_recientes
  ON public.turnos_caja (empresa_id, sede_id, abierto_en DESC, id DESC);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.arqueos_caja (
  empresa_id uuid NOT NULL,
  sede_id uuid NOT NULL,
  turno_id uuid NOT NULL,
  medio text NOT NULL,
  -- Lo que se le dijo a quien contó: si después se anula un pago, la suma cambia y esto no.
  esperado numeric(18,2) NOT NULL,
  contado numeric(18,2) NOT NULL,
  -- Por qué no cuadró. De una lista: escrito a mano podría traer datos de una persona.
  motivo text,
  -- Con los cuatro medios guardados no cabe otro renglón: un cierre no se amplía.
  PRIMARY KEY (empresa_id, turno_id, medio),
  CONSTRAINT arqueos_caja_turno FOREIGN KEY (empresa_id, sede_id, turno_id)
    REFERENCES public.turnos_caja (empresa_id, sede_id, id),
  CONSTRAINT arqueos_caja_medio CHECK (medio IN ('efectivo', 'tarjeta', 'nequi', 'transferencia')),
  CONSTRAINT arqueos_caja_montos CHECK (esperado = trunc(esperado) AND contado = trunc(contado)
    AND abs(contado) <= 999999999999 AND esperado <> 'NaN' AND (medio <> 'efectivo' OR contado >= 0)),
  CONSTRAINT arqueos_caja_diferencia CHECK ((esperado = contado) = (motivo IS NULL)),
  CONSTRAINT arqueos_caja_motivo CHECK (
    motivo IN ('medio-equivocado', 'otro-turno', 'sin-explicacion')
    OR (medio = 'efectivo' AND motivo = 'cambio-mal-dado')
    OR (medio = 'efectivo' AND motivo = 'gasto-o-retiro' AND contado < esperado)
    OR (medio <> 'efectivo' AND motivo = 'por-confirmar' AND contado < esperado))
);
--> statement-breakpoint
ALTER TABLE public.turnos_caja ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.turnos_caja FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.arqueos_caja ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.arqueos_caja FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS aislamiento ON public.turnos_caja;
--> statement-breakpoint
CREATE POLICY aislamiento ON public.turnos_caja FOR ALL
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (empresa_id = public.app_empresa_id() AND sede_id = ANY (public.app_sedes()))
  WITH CHECK (empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id());
--> statement-breakpoint
DROP POLICY IF EXISTS cambiar_en_sede_activa ON public.turnos_caja;
--> statement-breakpoint
CREATE POLICY cambiar_en_sede_activa ON public.turnos_caja AS RESTRICTIVE FOR UPDATE
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (sede_id = public.app_sede_id());
--> statement-breakpoint
DROP POLICY IF EXISTS cerrar_una_vez ON public.turnos_caja;
--> statement-breakpoint
-- WITH CHECK (true): sin él se exigiría que la fila nueva siguiera abierta.
CREATE POLICY cerrar_una_vez ON public.turnos_caja AS RESTRICTIVE FOR UPDATE
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (cerrado_en IS NULL) WITH CHECK (true);
--> statement-breakpoint
DROP POLICY IF EXISTS aislamiento ON public.arqueos_caja;
--> statement-breakpoint
CREATE POLICY aislamiento ON public.arqueos_caja FOR ALL
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (empresa_id = public.app_empresa_id() AND sede_id = ANY (public.app_sedes()))
  WITH CHECK (empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id());
--> statement-breakpoint
GRANT SELECT, INSERT (empresa_id, sede_id, id, base), UPDATE (cerrado_por)
  ON public.turnos_caja TO gesthor_app;
--> statement-breakpoint
GRANT SELECT, INSERT (empresa_id, sede_id, turno_id, medio, esperado, contado, motivo)
  ON public.arqueos_caja TO gesthor_app;
--> statement-breakpoint
-- Quién y cuándo cierra los pone la base, y solo si ya contó los cuatro medios.
CREATE OR REPLACE FUNCTION public.cerrar_caja_contada() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
BEGIN
  IF (SELECT count(*) FROM public.arqueos_caja a
       WHERE a.empresa_id = NEW.empresa_id AND a.turno_id = NEW.id) <> 4 THEN
    RAISE EXCEPTION 'turnos_caja: no se cierra sin contar los cuatro medios'
      USING ERRCODE = '23514', CONSTRAINT = 'cerrar_caja_contada';
  END IF;
  NEW.cerrado_por := nullif(current_setting('app.usuario_id', true), '')::uuid;
  NEW.cerrado_en := clock_timestamp();
  RETURN NEW;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.cerrar_caja_contada() FROM PUBLIC;
--> statement-breakpoint
DROP TRIGGER IF EXISTS cerrar_caja_contada ON public.turnos_caja;
--> statement-breakpoint
CREATE TRIGGER cerrar_caja_contada BEFORE UPDATE ON public.turnos_caja
  FOR EACH ROW EXECUTE FUNCTION public.cerrar_caja_contada();
--> statement-breakpoint
-- La caja que recibió el pago. NULL: se cobró sin abrir ninguna, como todo lo anterior a #97.
ALTER TABLE public.movimientos_folio ADD COLUMN IF NOT EXISTS turno_id uuid;
--> statement-breakpoint
ALTER TABLE public.movimientos_folio
  DROP CONSTRAINT IF EXISTS movimientos_folio_turno,
  DROP CONSTRAINT IF EXISTS movimientos_folio_turno_de_pago,
  ADD CONSTRAINT movimientos_folio_turno FOREIGN KEY (empresa_id, sede_id, turno_id)
    REFERENCES public.turnos_caja (empresa_id, sede_id, id),
  ADD CONSTRAINT movimientos_folio_turno_de_pago CHECK (turno_id IS NULL OR tipo = 'pago');
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS movimientos_folio_por_turno
  ON public.movimientos_folio (empresa_id, sede_id, turno_id) WHERE turno_id IS NOT NULL;
--> statement-breakpoint
-- Sin permiso para escribir turno_id: nadie le carga un pago a la caja de otro. Una anulación va a la del original,
-- aunque ya esté cerrada, porque dice que ese dinero nunca entró.
CREATE OR REPLACE FUNCTION public.pago_en_su_caja() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
BEGIN
  IF NEW.anula_id IS NOT NULL THEN
    SELECT o.turno_id INTO NEW.turno_id FROM public.movimientos_folio o
     WHERE o.empresa_id = NEW.empresa_id AND o.sede_id = NEW.sede_id AND o.id = NEW.anula_id;
  ELSE
    SELECT t.id INTO NEW.turno_id FROM public.turnos_caja t
     WHERE t.empresa_id = NEW.empresa_id AND t.sede_id = NEW.sede_id AND t.cerrado_en IS NULL
       AND t.abierto_por = nullif(current_setting('app.usuario_id', true), '')::uuid
       -- Aunque algún día se escriba sin el turno de las cuentas, no entra en una caja que se está cerrando.
       FOR SHARE;
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.pago_en_su_caja() FROM PUBLIC;
--> statement-breakpoint
DROP TRIGGER IF EXISTS pago_en_su_caja ON public.movimientos_folio;
--> statement-breakpoint
CREATE TRIGGER pago_en_su_caja BEFORE INSERT ON public.movimientos_folio
  FOR EACH ROW WHEN (NEW.tipo = 'pago') EXECUTE FUNCTION public.pago_en_su_caja();
--> statement-breakpoint
-- En una sede inactiva nadie entra: una caja abierta se quedaría así para siempre.
CREATE OR REPLACE FUNCTION public.sede_sin_cajas_abiertas() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE
  previas text := coalesce(current_setting('app.sedes', true), '');
  abiertas boolean;
BEGIN
  -- Quien la apaga puede estar parado en otra sede, y RLS escondería las de esta.
  PERFORM set_config('app.sedes', NEW.id::text, true);
  SELECT EXISTS (SELECT 1 FROM public.turnos_caja t
                  WHERE t.empresa_id = NEW.empresa_id AND t.sede_id = NEW.id
                    AND t.cerrado_en IS NULL) INTO abiertas;
  PERFORM set_config('app.sedes', previas, true);
  IF abiertas THEN
    RAISE EXCEPTION 'sedes: tiene cajas abiertas'
      USING ERRCODE = '23503', CONSTRAINT = 'sedes_con_cajas_abiertas';
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.sede_sin_cajas_abiertas() FROM PUBLIC;
--> statement-breakpoint
DROP TRIGGER IF EXISTS sede_sin_cajas_abiertas ON public.sedes;
--> statement-breakpoint
CREATE TRIGGER sede_sin_cajas_abiertas AFTER UPDATE OF estado ON public.sedes
  FOR EACH ROW WHEN (OLD.estado = 'activa' AND NEW.estado = 'inactiva')
  EXECUTE FUNCTION public.sede_sin_cajas_abiertas();
