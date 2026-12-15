-- Sesiones e intentos de acceso (#59, ADR-0012 §Sesión).
--   plataforma.sesiones: una fila por sesión (el `sid` del token). El refresh se guarda como SHA-256 y rota en
--   cada uso; los ya usados quedan en refresh_usados para detectar el reuso de uno robado.
--   plataforma.frenos_acceso: fallos por pareja correo e IP (clave SHA-256), para el freno progresivo.
-- gesthor_app no lee ni escribe sesiones: solo las funciones de gesthor_identidad (0005). Los frenos sí, porque
-- no guardan datos de ninguna cuenta (solo una clave derivada, contadores y fechas).
CREATE TABLE IF NOT EXISTS plataforma.sesiones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cuenta_id uuid NOT NULL REFERENCES plataforma.cuentas (id),
  empresa_id uuid NOT NULL,
  hash_refresh bytea NOT NULL CHECK (length(hash_refresh) = 32),
  creada_en timestamptz NOT NULL DEFAULT now(),
  usada_en timestamptz NOT NULL DEFAULT now(),
  vence_en timestamptz NOT NULL,
  revocada_en timestamptz,
  motivo_revocacion text CHECK (motivo_revocacion IN ('cierre', 'reuso', 'todas')),
  ip_aproximada text CHECK (length(ip_aproximada) <= 64),
  agente text CHECK (length(agente) <= 200),
  CONSTRAINT sesiones_refresh_unico UNIQUE (hash_refresh),
  CONSTRAINT sesiones_revocacion_con_motivo CHECK ((revocada_en IS NULL) = (motivo_revocacion IS NULL))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS sesiones_por_cuenta ON plataforma.sesiones (cuenta_id) WHERE revocada_en IS NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS plataforma.refresh_usados (
  hash bytea PRIMARY KEY CHECK (length(hash) = 32),
  sesion_id uuid NOT NULL REFERENCES plataforma.sesiones (id),
  usado_en timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS plataforma.frenos_acceso (
  clave bytea PRIMARY KEY CHECK (length(clave) = 32),
  fallos integer NOT NULL CHECK (fallos BETWEEN 1 AND 1000),
  ultimo_fallo timestamptz NOT NULL,
  bloqueado_hasta timestamptz
);
--> statement-breakpoint
-- Un miembro inactivo no entra: la pertenencia refleja su estado (lo mantiene sincronizar_pertenencia, 0005).
ALTER TABLE plataforma.pertenencias ADD COLUMN IF NOT EXISTS activa boolean NOT NULL DEFAULT true;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON plataforma.frenos_acceso TO gesthor_app;
--> statement-breakpoint
-- gesthor_identidad: solo lo que usan sus funciones de sesión.
GRANT SELECT (id, correo, nombre, hash, estado) ON plataforma.cuentas TO gesthor_identidad;
--> statement-breakpoint
GRANT UPDATE (activa) ON plataforma.pertenencias TO gesthor_identidad;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE (hash_refresh, usada_en, revocada_en, motivo_revocacion)
  ON plataforma.sesiones TO gesthor_identidad;
--> statement-breakpoint
GRANT SELECT, INSERT ON plataforma.refresh_usados TO gesthor_identidad;
--> statement-breakpoint
