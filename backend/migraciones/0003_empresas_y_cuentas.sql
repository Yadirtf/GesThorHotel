-- Registro de la empresa y su primera sede (#58, ADR-0012). plataforma.cuentas, nits_registrados y
-- pertenencias: sin RLS; solo las tocan funciones SECURITY DEFINER de gesthor_identidad (NOLOGIN).
-- public.empresas, sedes y miembros: datos de negocio con RLS por empresa (ADR-0005).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gesthor_identidad') THEN
    CREATE ROLE gesthor_identidad NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOINHERIT;
  END IF;
END
$$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA plataforma TO gesthor_identidad;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS plataforma.cuentas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  correo text NOT NULL CHECK (correo = lower(correo) AND length(correo) <= 254
    AND correo ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  nombre text NOT NULL CHECK (length(btrim(nombre)) BETWEEN 2 AND 120),
  hash text NOT NULL CHECK (hash LIKE '$argon2id$%' AND length(hash) <= 200),
  estado text NOT NULL DEFAULT 'sin-verificar' CHECK (estado IN ('sin-verificar', 'activa', 'suspendida')),
  creada_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT cuentas_correo_unico UNIQUE (correo)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS plataforma.nits_registrados (
  nit text NOT NULL CHECK (nit ~ '^[1-9][0-9]{5,14}$'),
  empresa_id uuid NOT NULL,
  registrado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT nits_registrados_unico PRIMARY KEY (nit),
  CONSTRAINT nits_registrados_empresa_unica UNIQUE (empresa_id)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS plataforma.pertenencias (
  cuenta_id uuid NOT NULL REFERENCES plataforma.cuentas (id),
  empresa_id uuid NOT NULL,
  PRIMARY KEY (cuenta_id, empresa_id)
);
--> statement-breakpoint
GRANT INSERT (id, correo, nombre, hash) ON plataforma.cuentas TO gesthor_identidad;
--> statement-breakpoint
GRANT INSERT (nit, empresa_id) ON plataforma.nits_registrados TO gesthor_identidad;
--> statement-breakpoint
GRANT INSERT ON plataforma.pertenencias TO gesthor_identidad;
--> statement-breakpoint
-- Para las comprobaciones de registrar_pertenencia y exigir_pertenencia: nada más que ids y fechas.
GRANT SELECT (id, creada_en) ON plataforma.cuentas TO gesthor_identidad;
--> statement-breakpoint
GRANT SELECT ON plataforma.pertenencias TO gesthor_identidad;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.empresas (
  empresa_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  nit text NOT NULL CHECK (nit ~ '^[1-9][0-9]{5,14}$'),
  digito_verificacion smallint NOT NULL CHECK (digito_verificacion BETWEEN 0 AND 9),
  razon_social text NOT NULL CHECK (length(btrim(razon_social)) BETWEEN 2 AND 200),
  creada_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (empresa_id, id),
  -- Una fila por empresa: su id es el mismo empresa_id (se conserva la forma de llave de ADR-0005).
  CONSTRAINT empresas_id_es_empresa CHECK (id = empresa_id),
  CONSTRAINT empresas_una_por_empresa UNIQUE (empresa_id)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.sedes (
  empresa_id uuid NOT NULL REFERENCES public.empresas (empresa_id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  nombre text NOT NULL CHECK (length(btrim(nombre)) BETWEEN 2 AND 120),
  ciudad text NOT NULL CHECK (length(btrim(ciudad)) BETWEEN 2 AND 80),
  habitaciones integer NOT NULL CHECK (habitaciones BETWEEN 1 AND 5000),
  zona_horaria text NOT NULL DEFAULT 'America/Bogota' CHECK (length(zona_horaria) <= 64),
  creada_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (empresa_id, id)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.miembros (
  empresa_id uuid NOT NULL REFERENCES public.empresas (empresa_id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  cuenta_id uuid NOT NULL REFERENCES plataforma.cuentas (id),
  es_dueno boolean NOT NULL DEFAULT false,
  estado text NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'inactivo')),
  creado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (empresa_id, id),
  CONSTRAINT miembros_cuenta_unica UNIQUE (empresa_id, cuenta_id)
);
--> statement-breakpoint
-- Una sola política FOR ALL por tabla, con el contexto de ejecutarEnEmpresa (ADR-0005 §3).
DO $$
DECLARE
  tabla text;
BEGIN
  FOREACH tabla IN ARRAY ARRAY['empresas', 'sedes', 'miembros'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tabla);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', tabla);
    EXECUTE format('DROP POLICY IF EXISTS aislamiento ON public.%I', tabla);
    EXECUTE format('CREATE POLICY aislamiento ON public.%I FOR ALL
      TO gesthor_app, gesthor_worker, gesthor_lectura
      USING (empresa_id = public.app_empresa_id())
      WITH CHECK (empresa_id = public.app_empresa_id())', tabla);
  END LOOP;
END
$$;
--> statement-breakpoint
-- El NIT no se edita ni la empresa se borra desde la API: cambiar un NIT es un trámite de soporte.
GRANT SELECT, INSERT, UPDATE (razon_social) ON public.empresas TO gesthor_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE (nombre, ciudad, habitaciones, zona_horaria) ON public.sedes TO gesthor_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE (estado) ON public.miembros TO gesthor_app;
--> statement-breakpoint
-- Crea la cuenta del registro como el usuario del contexto; exigir_pertenencia impide dejarla suelta.
CREATE OR REPLACE FUNCTION plataforma.crear_cuenta(p_id uuid, p_correo text, p_nombre text, p_hash text)
  RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
BEGIN
  IF nullif(current_setting('app.empresa_id', true), '') IS NULL
     OR p_id IS DISTINCT FROM nullif(current_setting('app.usuario_id', true), '')::uuid THEN
    RAISE EXCEPTION 'crear_cuenta: solo para el usuario del registro en curso' USING ERRCODE = '42501';
  END IF;
  INSERT INTO plataforma.cuentas (id, correo, nombre, hash)
    VALUES (p_id, lower(btrim(p_correo)), btrim(p_nombre), p_hash);
END
$$;
--> statement-breakpoint
-- Reserva el NIT al crear la empresa: único entre todas las empresas sin un índice global en public.
CREATE OR REPLACE FUNCTION plataforma.reservar_nit() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
BEGIN
  INSERT INTO plataforma.nits_registrados (nit, empresa_id) VALUES (NEW.nit, NEW.empresa_id);
  RETURN NULL;
END
$$;
--> statement-breakpoint
-- Anota en qué empresas está cada cuenta, para el inicio de sesión (#59). Hasta las invitaciones (#61) solo
-- entra el dueño fundador, con su cuenta de esta misma transacción: nadie se cuelga de una cuenta ajena.
CREATE OR REPLACE FUNCTION plataforma.registrar_pertenencia() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
BEGIN
  IF NOT NEW.es_dueno
     OR EXISTS (SELECT 1 FROM plataforma.pertenencias WHERE empresa_id = NEW.empresa_id)
     OR NOT EXISTS (SELECT 1 FROM plataforma.cuentas WHERE id = NEW.cuenta_id AND creada_en = now()) THEN
    RAISE EXCEPTION 'miembros: solo el dueño fundador, con su cuenta nueva' USING ERRCODE = '42501';
  END IF;
  INSERT INTO plataforma.pertenencias (cuenta_id, empresa_id) VALUES (NEW.cuenta_id, NEW.empresa_id)
    ON CONFLICT DO NOTHING;
  RETURN NULL;
END
$$;
--> statement-breakpoint
-- Ninguna cuenta queda suelta: al confirmar la transacción, cada cuenta nueva debe pertenecer a una empresa.
CREATE OR REPLACE FUNCTION plataforma.exigir_pertenencia() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM plataforma.pertenencias WHERE cuenta_id = NEW.id) THEN
    RAISE EXCEPTION 'cuentas: toda cuenta nueva pertenece a una empresa' USING ERRCODE = '42501';
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION plataforma.crear_cuenta(uuid, text, text, text), plataforma.reservar_nit(),
  plataforma.registrar_pertenencia(), plataforma.exigir_pertenencia() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION plataforma.crear_cuenta(uuid, text, text, text) TO gesthor_app;
--> statement-breakpoint
-- gesthor_identidad es dueño de las funciones. Para cambiar el dueño, quien migra debe ser miembro y el
-- nuevo dueño debe tener CREATE en el esquema; ambos permisos se quitan enseguida (lo verifican las pruebas).
GRANT gesthor_identidad TO CURRENT_USER;
--> statement-breakpoint
GRANT CREATE ON SCHEMA plataforma TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.crear_cuenta(uuid, text, text, text) OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.reservar_nit() OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.registrar_pertenencia() OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.exigir_pertenencia() OWNER TO gesthor_identidad;
--> statement-breakpoint
-- Los disparadores se crean mientras quien migra aún puede ejecutar las funciones.
DROP TRIGGER IF EXISTS reservar_nit ON public.empresas;
--> statement-breakpoint
CREATE TRIGGER reservar_nit AFTER INSERT ON public.empresas
  FOR EACH ROW EXECUTE FUNCTION plataforma.reservar_nit();
--> statement-breakpoint
DROP TRIGGER IF EXISTS registrar_pertenencia ON public.miembros;
--> statement-breakpoint
CREATE TRIGGER registrar_pertenencia AFTER INSERT ON public.miembros
  FOR EACH ROW EXECUTE FUNCTION plataforma.registrar_pertenencia();
--> statement-breakpoint
DROP TRIGGER IF EXISTS exigir_pertenencia ON plataforma.cuentas;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER exigir_pertenencia AFTER INSERT ON plataforma.cuentas
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION plataforma.exigir_pertenencia();
--> statement-breakpoint
REVOKE CREATE ON SCHEMA plataforma FROM gesthor_identidad;
--> statement-breakpoint
REVOKE gesthor_identidad FROM CURRENT_USER;
--> statement-breakpoint
