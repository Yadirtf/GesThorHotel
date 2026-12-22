-- Registro de actividad (#67, ADR-0016): quién hizo qué, cuándo y desde dónde. Cada evento de la outbox se copia
-- en la misma transacción que el cambio que lo produjo: o quedan los dos o ninguno. Se copia y no se lee la
-- outbox porque aquella es una cola que se podrá purgar (#190) y no tiene RLS.
-- Nadie edita ni borra una fila: los roles no tienen permiso y un disparador lo rechaza incluso para el dueño.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gesthor_auditoria') THEN
    CREATE ROLE gesthor_auditoria NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOINHERIT;
  END IF;
END
$$;
--> statement-breakpoint
GRANT gesthor_auditoria, gesthor_identidad TO CURRENT_USER;
--> statement-breakpoint
-- Ningún evento entra entre el relleno y el disparador: quien esté escribiendo termina antes, y los demás esperan.
-- Primero sesiones, como la API: activar el segundo factor o dar de baja toca sesiones y después la outbox.
LOCK TABLE plataforma.sesiones, plataforma.outbox IN SHARE ROW EXCLUSIVE MODE;
--> statement-breakpoint
-- Se crea y se rellena con lo que ya hay en la outbox una sola vez, antes de activar RLS.
DO $$
BEGIN
  IF to_regclass('public.auditoria') IS NOT NULL THEN
    RETURN;
  END IF;
  CREATE TABLE public.auditoria (
    empresa_id uuid NOT NULL,
    -- El id del evento en la outbox. Sin llaves foráneas: el registro sobrevive a lo que describe.
    id uuid NOT NULL,
    -- NULL en los hechos de la cuenta (identidad.*): entrar o cambiar la verificación no es de una sede.
    sede_id uuid,
    usuario_id uuid NOT NULL,
    tipo text NOT NULL CHECK (length(tipo) <= 100),
    version smallint NOT NULL,
    carga jsonb NOT NULL,
    -- Con milisegundos: es la llave de paginación y viaja por JavaScript.
    ocurrido_en timestamptz(3) NOT NULL,
    -- La hora de la base: delata un hecho anotado con otra fecha.
    registrado_en timestamptz NOT NULL,
    -- Desde dónde, sin guardar la red ni el navegador. NULL: no se sabe o no fue desde la app.
    dispositivo text CHECK (dispositivo IN ('celular', 'computador')),
    PRIMARY KEY (empresa_id, id)
  );
  INSERT INTO public.auditoria (empresa_id, id, sede_id, usuario_id, tipo, version, carga, ocurrido_en,
                                registrado_en)
  SELECT o.empresa_id, o.id, CASE WHEN o.tipo LIKE 'identidad.%' THEN NULL ELSE o.sede_id END, o.usuario_id,
         o.tipo, o.version, o.carga, o.ocurrido_en, o.registrado_en
    FROM plataforma.outbox o;
END
$$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS auditoria_por_fecha ON public.auditoria (empresa_id, ocurrido_en, id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS auditoria_por_usuario ON public.auditoria (empresa_id, usuario_id, ocurrido_en, id);
--> statement-breakpoint
ALTER TABLE public.auditoria ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.auditoria FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS aislamiento ON public.auditoria;
--> statement-breakpoint
-- Solo por empresa: quien la consulta es el dueño, que ve todas las sedes, también las desactivadas.
CREATE POLICY aislamiento ON public.auditoria FOR ALL
  TO gesthor_app, gesthor_worker, gesthor_lectura, gesthor_auditoria
  USING (empresa_id = public.app_empresa_id())
  WITH CHECK (empresa_id = public.app_empresa_id());
--> statement-breakpoint
GRANT SELECT ON public.auditoria TO gesthor_app;
--> statement-breakpoint
GRANT INSERT ON public.auditoria TO gesthor_auditoria;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO gesthor_auditoria;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.app_empresa_id() TO gesthor_auditoria;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.auditoria_inmutable() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog
  AS $$
BEGIN
  RAISE EXCEPTION 'auditoria: el registro no se edita ni se borra' USING ERRCODE = '42501';
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.auditoria_inmutable() FROM PUBLIC;
--> statement-breakpoint
DROP TRIGGER IF EXISTS auditoria_inmutable ON public.auditoria;
--> statement-breakpoint
CREATE TRIGGER auditoria_inmutable BEFORE UPDATE OR DELETE OR TRUNCATE ON public.auditoria
  FOR EACH STATEMENT EXECUTE FUNCTION public.auditoria_inmutable();
--> statement-breakpoint
-- También en una sesión en modo réplica, que se salta los disparadores normales.
ALTER TABLE public.auditoria ENABLE ALWAYS TRIGGER auditoria_inmutable;
--> statement-breakpoint
-- Entrar, salir o cambiar la verificación solo lo anota identidad: el rol de la API no puede fabricarlo.
CREATE OR REPLACE FUNCTION plataforma.outbox_fijar_contexto() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog
  AS $$
BEGIN
  IF NEW.tipo LIKE 'identidad.%' AND current_user = 'gesthor_app' THEN
    RAISE EXCEPTION 'outbox: los eventos de identidad los escribe identidad' USING ERRCODE = '42501';
  END IF;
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
GRANT CREATE ON SCHEMA plataforma TO gesthor_auditoria, gesthor_identidad;
--> statement-breakpoint
-- Mínima a propósito: si falla, falla el cambio que se está guardando.
CREATE OR REPLACE FUNCTION plataforma.auditar_evento() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  v_dispositivo text := current_setting('app.dispositivo', true);
BEGIN
  INSERT INTO public.auditoria
    (empresa_id, id, sede_id, usuario_id, tipo, version, carga, ocurrido_en, registrado_en, dispositivo)
  VALUES (NEW.empresa_id, NEW.id, CASE WHEN NEW.tipo LIKE 'identidad.%' THEN NULL ELSE NEW.sede_id END,
          NEW.usuario_id, NEW.tipo, NEW.version, NEW.carga, NEW.ocurrido_en, NEW.registrado_en,
          CASE WHEN v_dispositivo IN ('celular', 'computador') THEN v_dispositivo END);
  RETURN NULL;
END
$$;
--> statement-breakpoint
-- Abrir y cerrar sesión también quedan. Renovarla no (ocurre cada 10 minutos), ni las que se cierran como
-- consecuencia de otro hecho que ya tiene su evento (dar de baja, cambiar la verificación).
CREATE OR REPLACE FUNCTION plataforma.auditar_sesion() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM plataforma.evento_segundo_factor(NEW.cuenta_id, NEW.empresa_id, 'identidad.sesion-abierta',
      jsonb_build_object('metodo', NEW.metodo));
  ELSIF NEW.motivo_revocacion = 'cierre' THEN
    PERFORM plataforma.evento_segundo_factor(NEW.cuenta_id, NEW.empresa_id, 'identidad.sesion-cerrada', '{}');
  ELSIF NEW.motivo_revocacion = 'reuso' THEN
    PERFORM plataforma.evento_segundo_factor(NEW.cuenta_id, NEW.empresa_id, 'identidad.sesion-reusada', '{}');
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
ALTER FUNCTION plataforma.auditar_evento() OWNER TO gesthor_auditoria;
--> statement-breakpoint
ALTER FUNCTION plataforma.auditar_sesion() OWNER TO gesthor_identidad;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA plataforma FROM gesthor_auditoria, gesthor_identidad;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION plataforma.auditar_evento(), plataforma.auditar_sesion() FROM PUBLIC;
--> statement-breakpoint
DROP TRIGGER IF EXISTS auditar_evento ON plataforma.outbox;
--> statement-breakpoint
CREATE TRIGGER auditar_evento AFTER INSERT ON plataforma.outbox
  FOR EACH ROW EXECUTE FUNCTION plataforma.auditar_evento();
--> statement-breakpoint
DROP TRIGGER IF EXISTS auditar_sesion_abierta ON plataforma.sesiones;
--> statement-breakpoint
CREATE TRIGGER auditar_sesion_abierta AFTER INSERT ON plataforma.sesiones
  FOR EACH ROW EXECUTE FUNCTION plataforma.auditar_sesion();
--> statement-breakpoint
DROP TRIGGER IF EXISTS auditar_sesion_revocada ON plataforma.sesiones;
--> statement-breakpoint
CREATE TRIGGER auditar_sesion_revocada AFTER UPDATE OF revocada_en ON plataforma.sesiones
  FOR EACH ROW WHEN (OLD.revocada_en IS NULL AND NEW.revocada_en IS NOT NULL)
  EXECUTE FUNCTION plataforma.auditar_sesion();
--> statement-breakpoint
REVOKE gesthor_auditoria, gesthor_identidad FROM CURRENT_USER;
