-- A qué empresa y orden pertenece una referencia de Wompi (#76, ADR-0021). Un evento de la pasarela llega sin sesión:
-- esta tabla es lo único que se lee sin saber la empresa, y solo de a una referencia exacta. Compatible con la API
-- anterior. No copia pagos: solo pudo haber de prueba, y su aviso dirá que no se conoce.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gesthor_cobros') THEN
    CREATE ROLE gesthor_cobros NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOINHERIT;
  END IF;
END
$$;
--> statement-breakpoint
GRANT gesthor_cobros TO CURRENT_USER;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS plataforma.referencias_pago (
  referencia text PRIMARY KEY,
  empresa_id uuid NOT NULL,
  orden_id uuid NOT NULL,
  -- Desde qué sede y con qué cuenta se abrió el pago: el evento queda en la bitácora a nombre de quien pagó.
  sede_id uuid NOT NULL,
  cuenta_id uuid NOT NULL,
  FOREIGN KEY (empresa_id, referencia) REFERENCES public.pagos_plan (empresa_id, referencia)
);
--> statement-breakpoint
GRANT USAGE ON SCHEMA public, plataforma TO gesthor_cobros;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.app_sede_id() TO gesthor_cobros;
--> statement-breakpoint
GRANT SELECT, INSERT ON plataforma.referencias_pago TO gesthor_cobros;
--> statement-breakpoint
GRANT CREATE ON SCHEMA plataforma TO gesthor_cobros;
--> statement-breakpoint
-- Con el pago, en la misma transacción: nadie paga una referencia que después no se encuentre.
CREATE OR REPLACE FUNCTION plataforma.anotar_referencia_pago() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
BEGIN
  INSERT INTO plataforma.referencias_pago (referencia, empresa_id, orden_id, sede_id, cuenta_id)
  VALUES (NEW.referencia, NEW.empresa_id, NEW.orden_id, public.app_sede_id(),
          nullif(current_setting('app.usuario_id', true), '')::uuid);
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION plataforma.pago_por_referencia(p_referencia text)
  RETURNS TABLE (empresa_id uuid, orden_id uuid, sede_id uuid, cuenta_id uuid)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
  AS $$
  SELECT r.empresa_id, r.orden_id, r.sede_id, r.cuenta_id
    FROM plataforma.referencias_pago r WHERE r.referencia = p_referencia
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION plataforma.anotar_referencia_pago(), plataforma.pago_por_referencia(text) FROM PUBLIC;
--> statement-breakpoint
DROP TRIGGER IF EXISTS anotar_referencia_pago ON public.pagos_plan;
--> statement-breakpoint
CREATE TRIGGER anotar_referencia_pago AFTER INSERT ON public.pagos_plan
  FOR EACH ROW EXECUTE FUNCTION plataforma.anotar_referencia_pago();
--> statement-breakpoint
ALTER TABLE public.pagos_plan ENABLE ALWAYS TRIGGER anotar_referencia_pago;
--> statement-breakpoint
ALTER FUNCTION plataforma.anotar_referencia_pago() OWNER TO gesthor_cobros;
--> statement-breakpoint
ALTER FUNCTION plataforma.pago_por_referencia(text) OWNER TO gesthor_cobros;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION plataforma.pago_por_referencia(text) TO gesthor_app;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA plataforma FROM gesthor_cobros;
--> statement-breakpoint
REVOKE gesthor_cobros FROM CURRENT_USER;
