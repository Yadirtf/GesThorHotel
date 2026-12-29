-- Trasladar el saldo de una cuenta a la empresa que la paga (#101, ADR-0033). No es un pago: no entra
-- dinero, así que no toca movimientos_folio ni la caja. Un error se anula con su inverso. La API anterior no la conoce.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
-- Antes que nada: una venta en curso toma estadias y luego reservas. En el otro orden, las dos se bloquearían.
LOCK TABLE public.estadias IN SHARE ROW EXCLUSIVE MODE;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.traslados_folio (
  empresa_id uuid NOT NULL,
  sede_id uuid NOT NULL,
  -- Lo genera la app: un reintento no traslada dos veces.
  id uuid NOT NULL,
  reserva_id uuid NOT NULL,
  -- La cuenta de la reserva que queda en cero (ADR-0028).
  cuenta smallint NOT NULL,
  compania_id uuid NOT NULL,
  -- En pesos enteros. Negativo: anula a otro.
  monto numeric(18,2) NOT NULL,
  -- Los días que tenía la empresa ese día: cambiar su crédito después no mueve lo ya trasladado.
  plazo_dias smallint NOT NULL,
  -- La pone la base: la API no tiene permiso para escribirla.
  registrado_en timestamptz(3) NOT NULL DEFAULT clock_timestamp(),
  -- También la pone la base. Quien cobra ve quién lo pasó y quién lo deshizo.
  registrado_por uuid NOT NULL DEFAULT nullif(current_setting('app.usuario_id', true), '')::uuid,
  anula_id uuid,
  motivo text,
  PRIMARY KEY (empresa_id, id),
  CONSTRAINT traslados_folio_de_reserva UNIQUE (empresa_id, sede_id, reserva_id, id),
  -- Una sola vez. Los originales no chocan: NULL nunca es igual a NULL.
  CONSTRAINT traslados_folio_una_anulacion UNIQUE (empresa_id, anula_id),
  CONSTRAINT traslados_folio_reserva FOREIGN KEY (empresa_id, sede_id, reserva_id)
    REFERENCES public.reservas (empresa_id, sede_id, id),
  CONSTRAINT traslados_folio_compania FOREIGN KEY (empresa_id, compania_id)
    REFERENCES public.companias (empresa_id, id),
  CONSTRAINT traslados_folio_anula FOREIGN KEY (empresa_id, sede_id, reserva_id, anula_id)
    REFERENCES public.traslados_folio (empresa_id, sede_id, reserva_id, id),
  CONSTRAINT traslados_folio_cuenta CHECK (cuenta BETWEEN 1 AND 5),
  -- abs('NaN') es NaN, mayor que todo: también se rechaza.
  CONSTRAINT traslados_folio_monto CHECK (monto = trunc(monto) AND abs(monto) BETWEEN 1 AND 1000000000000),
  CONSTRAINT traslados_folio_plazo CHECK (plazo_dias BETWEEN 1 AND 90),
  CONSTRAINT traslados_folio_inverso CHECK (
    (anula_id IS NULL) = (monto > 0) AND (anula_id IS NULL) = (motivo IS NULL)),
  CONSTRAINT traslados_folio_motivo CHECK (
    motivo IN ('empresa-equivocada', 'cambio-la-cuenta', 'empresa-no-acepta'))
);
--> statement-breakpoint
-- El estado de cuenta, del más nuevo al más antiguo, y la suma de lo que debe.
CREATE INDEX IF NOT EXISTS traslados_folio_por_compania
  ON public.traslados_folio (empresa_id, compania_id, registrado_en DESC, id DESC);
--> statement-breakpoint
ALTER TABLE public.traslados_folio ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.traslados_folio FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS aislamiento ON public.traslados_folio;
--> statement-breakpoint
CREATE POLICY aislamiento ON public.traslados_folio FOR ALL
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (empresa_id = public.app_empresa_id() AND sede_id = ANY (public.app_sedes()))
  WITH CHECK (empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id());
--> statement-breakpoint
-- Sin UPDATE ni DELETE.
GRANT SELECT, INSERT (empresa_id, sede_id, id, reserva_id, cuenta, compania_id, monto, plazo_dias, anula_id, motivo)
  ON public.traslados_folio TO gesthor_app;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.traslado_anulado_copia_al_original() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
BEGIN
  SELECT o.cuenta, o.compania_id, o.plazo_dias INTO NEW.cuenta, NEW.compania_id, NEW.plazo_dias
    FROM public.traslados_folio o
   WHERE o.empresa_id = NEW.empresa_id AND o.id = NEW.anula_id AND o.sede_id = NEW.sede_id
     AND o.reserva_id = NEW.reserva_id AND o.anula_id IS NULL AND o.monto = -NEW.monto;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'traslados_folio: la anulación no corresponde al original'
      USING ERRCODE = '23514', CONSTRAINT = 'traslado_anulado_copia_al_original';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.traslado_anulado_copia_al_original() FROM PUBLIC;
--> statement-breakpoint
DROP TRIGGER IF EXISTS traslado_anulado_copia_al_original ON public.traslados_folio;
--> statement-breakpoint
CREATE TRIGGER traslado_anulado_copia_al_original BEFORE INSERT ON public.traslados_folio
  FOR EACH ROW WHEN (NEW.anula_id IS NOT NULL) EXECUTE FUNCTION public.traslado_anulado_copia_al_original();
--> statement-breakpoint
-- Lo que una empresa debe en toda la cadena. Quien traslada puede no tener acceso a las demás sedes: de ellas solo sale
-- el total. VOLATILE a propósito: después de esperar el bloqueo de la empresa ve lo ya confirmado.
CREATE OR REPLACE FUNCTION public.deuda_de_compania(p_compania uuid) RETURNS numeric
  LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE
  previas text := coalesce(current_setting('app.sedes', true), '');
  todas text;
  deuda numeric;
BEGIN
  SELECT string_agg(s.id::text, ',') INTO todas FROM public.sedes s WHERE s.empresa_id = public.app_empresa_id();
  PERFORM set_config('app.sedes', coalesce(todas, ''), true);
  SELECT coalesce(sum(t.monto), 0) INTO deuda FROM public.traslados_folio t
   WHERE t.empresa_id = public.app_empresa_id() AND t.compania_id = p_compania;
  PERFORM set_config('app.sedes', previas, true);
  RETURN deuda;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.deuda_de_compania(uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.deuda_de_compania(uuid) TO gesthor_app;
--> statement-breakpoint
-- Regla de folios sobre una tabla de companias (ADR-0014, punto 4): no se archiva a quien debe.
CREATE OR REPLACE FUNCTION public.compania_sin_deuda() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
BEGIN
  IF public.deuda_de_compania(NEW.id) <> 0 THEN
    RAISE EXCEPTION 'companias: tiene saldo por cobrar'
      USING ERRCODE = '23503', CONSTRAINT = 'companias_con_saldo';
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.compania_sin_deuda() FROM PUBLIC;
--> statement-breakpoint
DROP TRIGGER IF EXISTS compania_sin_deuda ON public.companias;
--> statement-breakpoint
CREATE TRIGGER compania_sin_deuda AFTER UPDATE OF archivada ON public.companias
  FOR EACH ROW WHEN (NEW.archivada AND NOT OLD.archivada) EXECUTE FUNCTION public.compania_sin_deuda();
--> statement-breakpoint
-- Y sobre una de empresas: en una sede apagada nadie vería lo que le deben. Quien la apaga puede estar en otra.
CREATE OR REPLACE FUNCTION public.sede_sin_cuentas_por_cobrar() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE
  previas text := coalesce(current_setting('app.sedes', true), '');
  deben boolean;
BEGIN
  PERFORM set_config('app.sedes', NEW.id::text, true);
  SELECT EXISTS (SELECT 1 FROM public.traslados_folio t
                  WHERE t.empresa_id = NEW.empresa_id AND t.sede_id = NEW.id
                  GROUP BY t.compania_id HAVING sum(t.monto) <> 0) INTO deben;
  PERFORM set_config('app.sedes', previas, true);
  IF deben THEN
    RAISE EXCEPTION 'sedes: tiene cuentas por cobrar'
      USING ERRCODE = '23503', CONSTRAINT = 'sedes_con_cuentas_por_cobrar';
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.sede_sin_cuentas_por_cobrar() FROM PUBLIC;
--> statement-breakpoint
DROP TRIGGER IF EXISTS sede_sin_cuentas_por_cobrar ON public.sedes;
--> statement-breakpoint
CREATE TRIGGER sede_sin_cuentas_por_cobrar AFTER UPDATE OF estado ON public.sedes
  FOR EACH ROW WHEN (OLD.estado = 'activa' AND NEW.estado = 'inactiva')
  EXECUTE FUNCTION public.sede_sin_cuentas_por_cobrar();
--> statement-breakpoint
-- Regla de folios sobre una tabla de reservas: con el check-in deshecho se podría cancelar o quitar noches ya cobradas.
CREATE OR REPLACE FUNCTION public.llegada_sin_traslado() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.traslados_folio t
              WHERE t.empresa_id = NEW.empresa_id AND t.sede_id = NEW.sede_id AND t.reserva_id = NEW.reserva_id
             HAVING sum(t.monto) <> 0) THEN
    RAISE EXCEPTION 'estadias: su saldo está trasladado a una empresa'
      USING ERRCODE = '23503', CONSTRAINT = 'estadias_con_traslado';
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.llegada_sin_traslado() FROM PUBLIC;
--> statement-breakpoint
DROP TRIGGER IF EXISTS llegada_sin_traslado ON public.estadias;
--> statement-breakpoint
CREATE TRIGGER llegada_sin_traslado AFTER UPDATE OF llegada_id ON public.estadias
  FOR EACH ROW WHEN (OLD.llegada_id IS NOT NULL AND NEW.llegada_id IS NULL)
  EXECUTE FUNCTION public.llegada_sin_traslado();
--> statement-breakpoint
-- De 0038, corre una vez por cada noche vendida. Con la tabla casi vacía una conexión guardaba el plan de leerla entera, y
-- después lo repetía en cada una de las 7.320 noches de un grupo grande: 1,7 s en vez de 0,15.
ALTER FUNCTION public.noche_de_su_estadia() SET enable_seqscan = off;
