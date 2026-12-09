-- Outbox transaccional, entregas por manejador e intentos (#54, ADR-0009).
-- Vive en plataforma (ADR-0005): sin RLS; cada rol tiene solo los permisos que necesita.
--   gesthor_app    escribe eventos en la misma transacción que su cambio (solo INSERT de 4 columnas).
--   gesthor_worker los lee, crea una entrega por manejador suscrito y registra cada intento.
-- La carga lleva ids, montos y fechas; nunca nombres, documentos ni otros datos personales (ADR-0009).
CREATE TABLE IF NOT EXISTS plataforma.outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL,
  sede_id uuid NOT NULL,
  usuario_id uuid NOT NULL,
  tipo text NOT NULL CHECK (tipo ~ '^[a-z][a-z0-9]*(\.[a-z][a-z0-9-]*)+$' AND length(tipo) <= 100),
  version smallint NOT NULL DEFAULT 1 CHECK (version BETWEEN 1 AND 100),
  carga jsonb NOT NULL CHECK (pg_column_size(carga) <= 16384),
  ocurrido_en timestamptz NOT NULL,
  registrado_en timestamptz NOT NULL DEFAULT now(),
  publicado_en timestamptz,
  intentos_publicacion integer NOT NULL DEFAULT 0,
  siguiente_intento_en timestamptz NOT NULL DEFAULT now(),
  ultimo_error text CHECK (length(ultimo_error) <= 500)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS outbox_pendientes
  ON plataforma.outbox (siguiente_intento_en, registrado_en) WHERE publicado_en IS NULL;
--> statement-breakpoint
-- Empresa, sede y usuario salen del contexto de la transacción (ejecutarEnEmpresa), nunca de quien inserta:
-- así nadie publica eventos a nombre de otra empresa. Sin contexto, el INSERT falla.
CREATE OR REPLACE FUNCTION plataforma.outbox_fijar_contexto() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog
  AS $$
BEGIN
  NEW.empresa_id := public.app_empresa_id();
  NEW.sede_id := public.app_sede_id();
  NEW.usuario_id := nullif(current_setting('app.usuario_id', true), '')::uuid;
  IF NEW.empresa_id IS NULL OR NEW.sede_id IS NULL OR NEW.usuario_id IS NULL THEN
    RAISE EXCEPTION 'outbox: el evento se registra dentro de ejecutarEnEmpresa';
  END IF;
  NEW.registrado_en := now();
  NEW.publicado_en := NULL;
  NEW.intentos_publicacion := 0;
  NEW.siguiente_intento_en := now();
  NEW.ultimo_error := NULL;
  RETURN NEW;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION plataforma.outbox_fijar_contexto() FROM PUBLIC;
--> statement-breakpoint
DROP TRIGGER IF EXISTS outbox_fijar_contexto ON plataforma.outbox;
--> statement-breakpoint
CREATE TRIGGER outbox_fijar_contexto BEFORE INSERT ON plataforma.outbox
  FOR EACH ROW EXECUTE FUNCTION plataforma.outbox_fijar_contexto();
--> statement-breakpoint
-- Una entrega por (evento, manejador suscrito al publicarse). Es la fuente de verdad del consumidor: un
-- trabajo de la cola sin entrega aquí no ejecuta nada. Procesada o abandonada no vuelve a ejecutarse.
CREATE TABLE IF NOT EXISTS plataforma.entregas (
  evento_id uuid NOT NULL REFERENCES plataforma.outbox (id),
  manejador text NOT NULL CHECK (manejador ~ '^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$' AND length(manejador) <= 100),
  encolada_en timestamptz NOT NULL DEFAULT now(),
  procesada_en timestamptz,
  abandonada_en timestamptz,
  -- Reclamo del consumidor que la está ejecutando: otro trabajo con la misma entrega espera, y solo quien
  -- tiene el reclamo (reclamo_id) puede cerrarla o liberarla.
  en_curso_hasta timestamptz,
  reclamo_id uuid,
  PRIMARY KEY (evento_id, manejador)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS entregas_pendientes
  ON plataforma.entregas (encolada_en) WHERE procesada_en IS NULL AND abandonada_en IS NULL;
--> statement-breakpoint
-- Cada intento de cada entrega, con su resultado. Nunca se edita ni se borra.
CREATE TABLE IF NOT EXISTS plataforma.intentos_evento (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  evento_id uuid NOT NULL,
  manejador text NOT NULL,
  intento integer NOT NULL CHECK (intento >= 1),
  resultado text NOT NULL CHECK (resultado IN ('exito', 'fallo', 'abandonado')),
  error text CHECK (length(error) <= 500),
  registrado_en timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (evento_id, manejador) REFERENCES plataforma.entregas (evento_id, manejador)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS intentos_evento_por_entrega
  ON plataforma.intentos_evento (evento_id, manejador);
--> statement-breakpoint
GRANT USAGE ON SCHEMA plataforma TO gesthor_app, gesthor_worker;
--> statement-breakpoint
GRANT INSERT (tipo, version, carga, ocurrido_en) ON plataforma.outbox TO gesthor_app;
--> statement-breakpoint
GRANT SELECT, UPDATE (publicado_en, intentos_publicacion, siguiente_intento_en, ultimo_error)
  ON plataforma.outbox TO gesthor_worker;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE (encolada_en, procesada_en, abandonada_en, en_curso_hasta, reclamo_id)
  ON plataforma.entregas TO gesthor_worker;
--> statement-breakpoint
GRANT SELECT, INSERT ON plataforma.intentos_evento TO gesthor_worker;
