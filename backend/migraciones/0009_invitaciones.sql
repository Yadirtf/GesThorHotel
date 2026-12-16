-- Invitaciones al equipo y personal sin correo (#61 parte B, ADR-0013).
--   plataforma.usuarios: usuarios cortos (ana.brisas), únicos en todo el sistema porque el inicio de sesión no
--     lleva empresa. Se reservan al invitar y quedan de la cuenta al aceptar.
--   public.invitaciones: dato de negocio con RLS por empresa. No guarda correo: el enlace viaja por WhatsApp.
--   plataforma.tokens_invitacion: el SHA-256 del token, para encontrarlo sin saber la empresa.
-- Aceptar ocurre en una sola función de gesthor_identidad que ejecuta gesthor_sesion.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE plataforma.cuentas ALTER COLUMN correo DROP NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS plataforma.usuarios (
  usuario text PRIMARY KEY CHECK (usuario ~ '^[a-z][a-z0-9]{0,19}\.[a-z0-9]{2,24}$'),
  cuenta_id uuid UNIQUE REFERENCES plataforma.cuentas (id),
  invitacion_id uuid UNIQUE,
  empresa_id uuid,
  reservado_en timestamptz NOT NULL DEFAULT now(),
  -- Reservado por una invitación de una empresa, o ya de una cuenta: nunca las dos cosas ni ninguna.
  CONSTRAINT usuarios_dueno_unico CHECK (
    (cuenta_id IS NOT NULL AND invitacion_id IS NULL AND empresa_id IS NULL)
    OR (cuenta_id IS NULL AND invitacion_id IS NOT NULL AND empresa_id IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.invitaciones (
  empresa_id uuid NOT NULL REFERENCES public.empresas (empresa_id),
  id uuid NOT NULL,
  nombre text NOT NULL CHECK (length(btrim(nombre)) BETWEEN 2 AND 120),
  usuario text NOT NULL CHECK (length(usuario) <= 45),
  roles jsonb NOT NULL CHECK (jsonb_typeof(roles) = 'array' AND jsonb_array_length(roles) BETWEEN 1 AND 50),
  estado text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'aceptada', 'anulada')),
  creada_por uuid NOT NULL,
  vence_en timestamptz NOT NULL,
  reenvios smallint NOT NULL DEFAULT 0 CHECK (reenvios BETWEEN 0 AND 10),
  miembro_id uuid,
  aceptada_en timestamptz,
  creada_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (empresa_id, id),
  FOREIGN KEY (empresa_id, creada_por) REFERENCES public.miembros (empresa_id, id),
  -- El miembro se crea después de marcar la invitación (lo exige registrar_pertenencia): llave diferida.
  FOREIGN KEY (empresa_id, miembro_id) REFERENCES public.miembros (empresa_id, id)
    DEFERRABLE INITIALLY DEFERRED,
  CONSTRAINT invitaciones_aceptada_completa
    CHECK ((estado = 'aceptada') = (miembro_id IS NOT NULL AND aceptada_en IS NOT NULL))
);
--> statement-breakpoint
-- Una invitación solo sale de pendiente (a aceptada o anulada) y nunca vuelve: anulada no revive.
CREATE OR REPLACE FUNCTION public.invitacion_sin_vuelta() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog
  AS $$
BEGIN
  IF OLD.estado <> 'pendiente' AND NEW.estado IS DISTINCT FROM OLD.estado THEN
    RAISE EXCEPTION 'invitaciones: una invitación aceptada o anulada no cambia' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.invitacion_sin_vuelta() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER invitacion_sin_vuelta BEFORE UPDATE OF estado ON public.invitaciones
  FOR EACH ROW EXECUTE FUNCTION public.invitacion_sin_vuelta();
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS invitaciones_pendientes ON public.invitaciones (empresa_id, vence_en)
  WHERE estado = 'pendiente';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS plataforma.tokens_invitacion (
  hash bytea PRIMARY KEY CHECK (length(hash) = 32),
  invitacion_id uuid NOT NULL UNIQUE,
  empresa_id uuid NOT NULL,
  vence_en timestamptz NOT NULL,
  usado_en timestamptz
);
--> statement-breakpoint
ALTER TABLE public.invitaciones ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.invitaciones FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
-- gesthor_identidad entra a las tablas que toca al aceptar, siempre con la empresa del token en el contexto.
DO $$
DECLARE
  tabla text;
BEGIN
  FOREACH tabla IN ARRAY ARRAY['empresas', 'sedes', 'miembros', 'roles_sede', 'invitaciones'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS aislamiento ON public.%I', tabla);
    EXECUTE format('CREATE POLICY aislamiento ON public.%I FOR ALL
      TO gesthor_app, gesthor_worker, gesthor_lectura, gesthor_identidad
      USING (empresa_id = public.app_empresa_id())
      WITH CHECK (empresa_id = public.app_empresa_id())', tabla);
  END LOOP;
END
$$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO gesthor_identidad;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.app_empresa_id(), public.app_sede_id() TO gesthor_identidad;
--> statement-breakpoint
-- gesthor_app crea y anula; nunca marca aceptada ni elige el miembro (lo hace aceptar_invitacion).
GRANT SELECT, INSERT (empresa_id, id, nombre, usuario, roles, creada_por, vence_en),
  UPDATE (estado, vence_en, reenvios) ON public.invitaciones TO gesthor_app;
--> statement-breakpoint
GRANT SELECT, UPDATE (estado, miembro_id, aceptada_en) ON public.invitaciones TO gesthor_identidad;
--> statement-breakpoint
GRANT SELECT (empresa_id, razon_social) ON public.empresas TO gesthor_identidad;
--> statement-breakpoint
GRANT SELECT (empresa_id, id, nombre) ON public.sedes TO gesthor_identidad;
--> statement-breakpoint
GRANT SELECT (empresa_id, id, es_dueno, estado), INSERT (empresa_id, id, cuenta_id) ON public.miembros
  TO gesthor_identidad;
--> statement-breakpoint
GRANT SELECT, INSERT (empresa_id, miembro_id, sede_id, rol) ON public.roles_sede TO gesthor_identidad;
--> statement-breakpoint
GRANT INSERT (estado) ON plataforma.cuentas TO gesthor_identidad;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON plataforma.usuarios, plataforma.tokens_invitacion
  TO gesthor_identidad;
--> statement-breakpoint
GRANT INSERT (tipo, version, carga, ocurrido_en) ON plataforma.outbox TO gesthor_identidad;
--> statement-breakpoint
-- Reserva un usuario libre a partir de la base (ana.brisas, ana.brisas2…, y luego 4 cifras al azar).
CREATE OR REPLACE FUNCTION plataforma.reservar_usuario(p_base text, p_invitacion uuid) RETURNS text
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  empresa uuid := public.app_empresa_id();
  candidato text;
  reservado text;
BEGIN
  IF empresa IS NULL OR p_base !~ '^[a-z][a-z0-9]{0,19}\.[a-z0-9]{2,20}$' THEN
    RAISE EXCEPTION 'reservar_usuario: base inválida o sin empresa' USING ERRCODE = '22023';
  END IF;
  FOR intento IN 1..109 LOOP
    candidato := CASE WHEN intento = 1 THEN p_base
                      WHEN intento <= 99 THEN p_base || intento
                      ELSE p_base || (1000 + floor(random() * 9000))::int END;
    INSERT INTO plataforma.usuarios (usuario, invitacion_id, empresa_id)
      VALUES (candidato, p_invitacion, empresa) ON CONFLICT (usuario) DO NOTHING
      RETURNING usuario INTO reservado;
    IF reservado IS NOT NULL THEN RETURN reservado; END IF;
  END LOOP;
  RAISE EXCEPTION 'reservar_usuario: sin usuario libre para %', p_base USING ERRCODE = '23505';
END
$$;
--> statement-breakpoint
-- Guarda el hash del token de una invitación de la empresa del contexto; reenviar reemplaza el anterior.
CREATE OR REPLACE FUNCTION plataforma.emitir_token_invitacion(p_invitacion uuid, p_hash bytea, p_vence timestamptz)
  RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  empresa uuid := public.app_empresa_id();
BEGIN
  IF empresa IS NULL THEN
    RAISE EXCEPTION 'emitir_token_invitacion: sin empresa' USING ERRCODE = '42501';
  END IF;
  -- Defensa en profundidad (ADR-0013): aunque una inyección en gesthor_app llegara aquí, el enlace dura como
  -- mucho 72 h y solo sale de una invitación pendiente creada por un dueño o administrador activo.
  IF p_vence > now() + interval '72 hours 1 minute' OR NOT EXISTS (
       SELECT 1 FROM public.invitaciones i JOIN public.miembros m
           ON m.empresa_id = i.empresa_id AND m.id = i.creada_por AND m.estado = 'activo'
        WHERE i.empresa_id = empresa AND i.id = p_invitacion AND i.estado = 'pendiente'
          AND (m.es_dueno OR EXISTS (SELECT 1 FROM public.roles_sede r
                WHERE r.empresa_id = m.empresa_id AND r.miembro_id = m.id AND r.rol = 'administrador'))) THEN
    RAISE EXCEPTION 'emitir_token_invitacion: invitación no válida' USING ERRCODE = '42501';
  END IF;
  DELETE FROM plataforma.tokens_invitacion WHERE invitacion_id = p_invitacion AND empresa_id = empresa;
  INSERT INTO plataforma.tokens_invitacion (hash, invitacion_id, empresa_id, vence_en)
    VALUES (p_hash, p_invitacion, empresa, p_vence);
END
$$;
--> statement-breakpoint
-- Anular: el enlace deja de servir y el usuario reservado queda libre.
CREATE OR REPLACE FUNCTION plataforma.retirar_invitacion(p_invitacion uuid) RETURNS void
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  empresa uuid := public.app_empresa_id();
BEGIN
  DELETE FROM plataforma.tokens_invitacion WHERE invitacion_id = p_invitacion AND empresa_id = empresa;
  DELETE FROM plataforma.usuarios WHERE invitacion_id = p_invitacion AND empresa_id = empresa;
END
$$;
--> statement-breakpoint
