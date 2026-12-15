-- Sesiones e intentos de acceso (#59, ADR-0012 §Sesión).
--   plataforma.sesiones: una fila por sesión (el `sid` del token). El refresh se guarda como SHA-256 y rota en
--   cada uso; los ya usados quedan en refresh_usados para detectar el reuso de uno robado.
--   plataforma.frenos_acceso: fallos por pareja correo e IP (clave SHA-256), para el freno progresivo.
-- gesthor_app no lee ni escribe sesiones ni frenos. Abrir, rotar y cerrar sesiones, leer credenciales y
-- llevar los frenos lo hace solo gesthor_sesion: un rol de conexión propio (DATABASE_URL_SESION) que usa
-- solo la capa de sesión. Así una inyección SQL en un módulo de negocio no puede emitir sesiones (ADR-0012).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gesthor_sesion') THEN
    CREATE ROLE gesthor_sesion NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END
$$;
--> statement-breakpoint
ALTER ROLE gesthor_sesion SET search_path = public, pg_temp;
--> statement-breakpoint
GRANT USAGE ON SCHEMA plataforma TO gesthor_sesion;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS plataforma.sesiones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cuenta_id uuid NOT NULL REFERENCES plataforma.cuentas (id),
  empresa_id uuid NOT NULL,
  hash_refresh bytea NOT NULL CHECK (length(hash_refresh) = 32),
  creada_en timestamptz NOT NULL DEFAULT now(),
  usada_en timestamptz NOT NULL DEFAULT now(),
  vence_en timestamptz NOT NULL,
  -- Cómo se entró (amr): se conserva al renovar, para que una sesión con PIN no pase a valer como contraseña.
  metodo text NOT NULL CHECK (metodo IN ('pwd', 'otp', 'pin')),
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
CREATE INDEX IF NOT EXISTS refresh_usados_por_sesion ON plataforma.refresh_usados (sesion_id);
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
GRANT SELECT, INSERT, UPDATE, DELETE ON plataforma.frenos_acceso TO gesthor_sesion;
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
