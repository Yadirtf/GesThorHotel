-- Roles y funciones de contexto para el aislamiento multi-empresa (ADR-0005).
-- Los roles se crean por SQL, sin LOGIN: así no heredan neon_superuser (que tiene BYPASSRLS).
-- Para habilitar la API con gesthor_app, se ejecuta una sola vez en el editor SQL de Neon:
--   ALTER ROLE gesthor_app LOGIN PASSWORD '...';
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gesthor_app') THEN
    CREATE ROLE gesthor_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gesthor_worker') THEN
    CREATE ROLE gesthor_worker NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gesthor_lectura') THEN
    CREATE ROLE gesthor_lectura NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END
$$;
--> statement-breakpoint
-- Nadie más que el dueño crea objetos; los roles de la aplicación solo usan el esquema de negocio.
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO gesthor_app, gesthor_worker, gesthor_lectura;
--> statement-breakpoint
-- Esquema de la plataforma (catálogo, outbox, eventos de pagos): sin RLS y sin permisos por defecto.
-- Cada permiso se da tabla por tabla en su migración.
CREATE SCHEMA IF NOT EXISTS plataforma;
--> statement-breakpoint
REVOKE ALL ON SCHEMA plataforma FROM PUBLIC;
--> statement-breakpoint
-- Funciones de contexto. Leen lo que ejecutarEnEmpresa fija con set_config(..., true).
-- Sin contexto devuelven NULL o un arreglo vacío, y las políticas fallan cerradas.
CREATE OR REPLACE FUNCTION public.app_empresa_id() RETURNS uuid
  LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog
  AS $$ SELECT nullif(current_setting('app.empresa_id', true), '')::uuid $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.app_sede_id() RETURNS uuid
  LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog
  AS $$ SELECT nullif(current_setting('app.sede_id', true), '')::uuid $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.app_sedes() RETURNS uuid[]
  LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog
  AS $$ SELECT coalesce(string_to_array(nullif(current_setting('app.sedes', true), ''), ',')::uuid[], '{}') $$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.app_empresa_id(), public.app_sede_id(), public.app_sedes() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.app_empresa_id(), public.app_sede_id(), public.app_sedes()
  TO gesthor_app, gesthor_worker, gesthor_lectura;
--> statement-breakpoint
-- Sin tablas temporales: con el pooler de Neon (modo transacción) una tabla temporal podría tapar a la
-- de public en la misma conexión del servidor y capturar filas de otra empresa sin pasar por RLS.
DO $$
BEGIN
  EXECUTE format('REVOKE TEMPORARY ON DATABASE %I FROM PUBLIC', current_database());
END
$$;
--> statement-breakpoint
ALTER ROLE gesthor_app SET search_path = public, pg_temp;
--> statement-breakpoint
ALTER ROLE gesthor_worker SET search_path = public, pg_temp;
--> statement-breakpoint
ALTER ROLE gesthor_lectura SET search_path = public, pg_temp;
--> statement-breakpoint
-- Guarda final: si algo de lo anterior no quedó como se espera (p. ej. la migración no corrió con el dueño
-- de la base y un REVOKE solo dio WARNING), la migración falla en vez de seguir en silencio.
DO $$
DECLARE
  rol text;
BEGIN
  FOREACH rol IN ARRAY ARRAY['gesthor_app', 'gesthor_worker', 'gesthor_lectura'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = rol AND (rolsuper OR rolbypassrls)) THEN
      RAISE EXCEPTION 'El rol % puede saltarse RLS', rol;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_auth_members m JOIN pg_roles r ON r.oid = m.member WHERE r.rolname = rol) THEN
      RAISE EXCEPTION 'El rol % hereda de otro rol', rol;
    END IF;
    IF has_schema_privilege(rol, 'public', 'CREATE') THEN
      RAISE EXCEPTION 'El rol % puede crear objetos en public', rol;
    END IF;
    IF has_database_privilege(rol, current_database(), 'TEMPORARY') THEN
      RAISE EXCEPTION 'El rol % puede crear tablas temporales', rol;
    END IF;
  END LOOP;
END
$$;
