-- Dispositivos compartidos de una sede (#203, primera parte de #66, ADR-0012). Tabla de plataforma sin RLS, como
-- sesiones: se lee con la cookie del dispositivo, antes de saber la empresa. Solo la tocan funciones de
-- gesthor_identidad que ejecuta gesthor_sesion. Compatible con la API anterior: solo agrega.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
-- Primero sesiones, como la API: abrir o cerrar una toca sesiones y después la outbox (véase 0022).
LOCK TABLE plataforma.sesiones IN ACCESS EXCLUSIVE MODE;
--> statement-breakpoint
GRANT gesthor_identidad TO CURRENT_USER;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS plataforma.dispositivos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL,
  sede_id uuid NOT NULL,
  nombre text NOT NULL CHECK (length(btrim(nombre)) BETWEEN 2 AND 40),
  hash_token bytea NOT NULL UNIQUE CHECK (length(hash_token) = 32),
  creado_en timestamptz NOT NULL DEFAULT now(),
  vence_en timestamptz NOT NULL,
  revocado_en timestamptz,
  FOREIGN KEY (empresa_id, sede_id) REFERENCES public.sedes (empresa_id, id),
  CONSTRAINT dispositivos_vida CHECK (vence_en <= creado_en + interval '90 days')
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS dispositivos_por_sede ON plataforma.dispositivos (empresa_id, sede_id)
  WHERE revocado_en IS NULL;
--> statement-breakpoint
ALTER TABLE plataforma.sesiones
  ADD COLUMN IF NOT EXISTS dispositivo_id uuid REFERENCES plataforma.dispositivos (id),
  ADD COLUMN IF NOT EXISTS activa_en timestamptz;
--> statement-breakpoint
ALTER TABLE plataforma.sesiones DROP CONSTRAINT IF EXISTS sesiones_dispositivo_con_actividad;
--> statement-breakpoint
-- Una sesión de PIN solo existe en un dispositivo compartido.
ALTER TABLE plataforma.sesiones ADD CONSTRAINT sesiones_dispositivo_con_actividad CHECK (
  (dispositivo_id IS NULL) = (activa_en IS NULL) AND (metodo <> 'pin' OR dispositivo_id IS NOT NULL));
--> statement-breakpoint
ALTER TABLE plataforma.sesiones DROP CONSTRAINT IF EXISTS sesiones_motivo_valido;
--> statement-breakpoint
ALTER TABLE plataforma.sesiones ADD CONSTRAINT sesiones_motivo_valido
  CHECK (motivo_revocacion IN ('cierre', 'reuso', 'todas', 'baja', 'segundo-factor', 'dispositivo'));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS sesiones_por_dispositivo ON plataforma.sesiones (dispositivo_id)
  WHERE dispositivo_id IS NOT NULL;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON plataforma.dispositivos TO gesthor_identidad;
--> statement-breakpoint
GRANT UPDATE (dispositivo_id, activa_en) ON plataforma.sesiones TO gesthor_identidad;
--> statement-breakpoint
GRANT SELECT (estado) ON public.sedes TO gesthor_identidad;
--> statement-breakpoint
GRANT CREATE ON SCHEMA plataforma TO gesthor_identidad;
--> statement-breakpoint
-- Interna: ¿quien tiene la sesión administra esa sede? Se relee aquí, no se cree a la API.
CREATE OR REPLACE FUNCTION plataforma.administra_sede(p_sede uuid) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
  AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.miembros m
      JOIN public.sedes s ON s.empresa_id = m.empresa_id AND s.id = p_sede AND s.estado = 'activa'
     WHERE m.empresa_id = nullif(current_setting('app.empresa_id', true), '')::uuid
       AND m.cuenta_id = nullif(current_setting('app.usuario_id', true), '')::uuid AND m.estado = 'activo'
       AND (m.es_dueno OR EXISTS (SELECT 1 FROM public.roles_sede r WHERE r.empresa_id = m.empresa_id
              AND r.miembro_id = m.id AND r.sede_id = p_sede AND r.rol = 'administrador')));
$$;
--> statement-breakpoint
-- Interna: el evento, con la sede del dispositivo aunque se pida desde otra.
CREATE OR REPLACE FUNCTION plataforma.evento_dispositivo(p_tipo text, p_id uuid, p_sede uuid, p_nombre text)
  RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  previa_sede text := coalesce(current_setting('app.sede_id', true), '');
BEGIN
  PERFORM set_config('app.sede_id', p_sede::text, true);
  INSERT INTO plataforma.outbox (tipo, version, carga, ocurrido_en)
    VALUES (p_tipo, 1, jsonb_build_object('dispositivoId', p_id, 'sedeId', p_sede, 'nombre', p_nombre), now());
  PERFORM set_config('app.sede_id', previa_sede, true);
END
$$;
--> statement-breakpoint
-- Interna: apaga un dispositivo y cierra lo que tenga abierto, con su evento. La sesión p_sid, la de quien lo pide,
-- sigue abierta pero deja de estar atada. Las de otra empresa en ese navegador no se tocan: conservan su límite.
CREATE OR REPLACE FUNCTION plataforma.apagar_dispositivo(p_id uuid, p_sid uuid) RETURNS void
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  d plataforma.dispositivos;
BEGIN
  UPDATE plataforma.dispositivos x SET revocado_en = now() WHERE x.id = p_id AND x.revocado_en IS NULL
    RETURNING * INTO d;
  IF NOT FOUND THEN RETURN; END IF;
  UPDATE plataforma.sesiones s SET revocada_en = now(), motivo_revocacion = 'dispositivo'
   WHERE s.dispositivo_id = p_id AND s.empresa_id = d.empresa_id AND s.revocada_en IS NULL AND s.id IS DISTINCT FROM p_sid;
  UPDATE plataforma.sesiones s SET dispositivo_id = NULL, activa_en = NULL
   WHERE s.dispositivo_id = p_id AND s.id = p_sid AND s.metodo <> 'pin';
  PERFORM plataforma.evento_dispositivo('identidad.dispositivo-revocado', d.id, d.sede_id, d.nombre);
END
$$;
--> statement-breakpoint
-- Ata una sesión recién abierta con contraseña al dispositivo de la cookie: desde ahí vence a los 15 minutos sin uso.
-- false: la cookie ya no sirve y la sesión queda normal.
CREATE OR REPLACE FUNCTION plataforma.atar_sesion(p_sid uuid, p_token bytea) RETURNS boolean
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  v_id uuid;
BEGIN
  SELECT d.id INTO v_id FROM plataforma.dispositivos d
   WHERE d.hash_token = p_token AND d.revocado_en IS NULL AND d.vence_en > now() FOR SHARE;
  IF NOT FOUND THEN RETURN false; END IF;
  UPDATE plataforma.sesiones s SET dispositivo_id = v_id, activa_en = now()
   WHERE s.id = p_sid AND s.revocada_en IS NULL AND s.metodo <> 'pin';
  RETURN FOUND;
END
$$;
--> statement-breakpoint
-- 'ok' | 'sin-permiso' | 'tope' | 'nombre-repetido'. Si el navegador ya era un dispositivo de esta empresa, el
-- anterior se apaga. La sesión de quien lo marca queda atada como cualquier otra.
CREATE OR REPLACE FUNCTION plataforma.inscribir_dispositivo(
  p_sede uuid, p_nombre text, p_token bytea, p_anterior bytea, p_sid uuid)
  RETURNS TABLE (resultado text, id uuid, vence_en timestamptz)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  v_empresa uuid := nullif(current_setting('app.empresa_id', true), '')::uuid;
  v_actor uuid := nullif(current_setting('app.usuario_id', true), '')::uuid;
  v_previo uuid;
  d plataforma.dispositivos;
BEGIN
  IF NOT plataforma.administra_sede(p_sede) THEN
    RETURN QUERY SELECT 'sin-permiso'::text, NULL::uuid, NULL::timestamptz; RETURN;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('dispositivos:' || p_sede::text, 0));
  SELECT x.id INTO v_previo FROM plataforma.dispositivos x
   WHERE x.hash_token = p_anterior AND x.empresa_id = v_empresa AND x.revocado_en IS NULL;
  -- Si la respuesta se perdió, el navegador no tiene la cookie pero la sesión ya quedó atada: repetir el nombre es el
  -- mismo intento, no otro dispositivo.
  IF v_previo IS NULL THEN
    SELECT x.id INTO v_previo FROM plataforma.sesiones s JOIN plataforma.dispositivos x ON x.id = s.dispositivo_id
     WHERE s.id = p_sid AND s.cuenta_id = v_actor AND x.empresa_id = v_empresa AND x.sede_id = p_sede
       AND x.revocado_en IS NULL AND lower(x.nombre) = lower(btrim(p_nombre));
  END IF;
  IF (SELECT count(*) FROM plataforma.dispositivos x WHERE x.empresa_id = v_empresa AND x.sede_id = p_sede
         AND x.revocado_en IS NULL AND x.vence_en > now() AND x.id IS DISTINCT FROM v_previo) >= 20 THEN
    RETURN QUERY SELECT 'tope'::text, NULL::uuid, NULL::timestamptz; RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM plataforma.dispositivos x WHERE x.empresa_id = v_empresa AND x.sede_id = p_sede
         AND x.revocado_en IS NULL AND x.vence_en > now() AND x.id IS DISTINCT FROM v_previo
         AND lower(x.nombre) = lower(btrim(p_nombre))) THEN
    RETURN QUERY SELECT 'nombre-repetido'::text, NULL::uuid, NULL::timestamptz; RETURN;
  END IF;
  IF v_previo IS NOT NULL THEN PERFORM plataforma.apagar_dispositivo(v_previo, p_sid); END IF;
  INSERT INTO plataforma.dispositivos AS x (empresa_id, sede_id, nombre, hash_token, vence_en)
    VALUES (v_empresa, p_sede, btrim(p_nombre), p_token, now() + interval '90 days') RETURNING * INTO d;
  UPDATE plataforma.sesiones s SET dispositivo_id = d.id, activa_en = now()
   WHERE s.id = p_sid AND s.cuenta_id = v_actor AND s.empresa_id = v_empresa AND s.revocada_en IS NULL;
  PERFORM plataforma.evento_dispositivo('identidad.dispositivo-inscrito', d.id, d.sede_id, d.nombre);
  RETURN QUERY SELECT 'ok'::text, d.id, d.vence_en;
END
$$;
--> statement-breakpoint
-- Los vigentes de la sede, solo para quien la administra; es_este: el del navegador que pregunta.
CREATE OR REPLACE FUNCTION plataforma.dispositivos_de_sede(p_sede uuid, p_token bytea)
  RETURNS TABLE (id uuid, nombre text, creado_en timestamptz, vence_en timestamptz, es_este boolean)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
  AS $$
  SELECT d.id, d.nombre, d.creado_en, d.vence_en, coalesce(d.hash_token = p_token, false)
    FROM plataforma.dispositivos d
   WHERE d.empresa_id = nullif(current_setting('app.empresa_id', true), '')::uuid AND d.sede_id = p_sede
     AND d.revocado_en IS NULL AND d.vence_en > now() AND plataforma.administra_sede(p_sede)
   ORDER BY d.creado_en DESC, d.id LIMIT 20;
$$;
--> statement-breakpoint
-- true si el dispositivo es de esa sede y ya no sirve (repetirlo no hace nada más); false si no es suyo.
CREATE OR REPLACE FUNCTION plataforma.revocar_dispositivo(p_sede uuid, p_id uuid, p_sid uuid) RETURNS boolean
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
BEGIN
  IF NOT plataforma.administra_sede(p_sede) OR NOT EXISTS (
    SELECT 1 FROM plataforma.dispositivos d WHERE d.id = p_id AND d.sede_id = p_sede
       AND d.empresa_id = nullif(current_setting('app.empresa_id', true), '')::uuid) THEN
    RETURN false;
  END IF;
  PERFORM plataforma.apagar_dispositivo(p_id, p_sid);
  RETURN true;
END
$$;
--> statement-breakpoint
-- Igual que en 0012, más: en un dispositivo compartido, 15 minutos sin uso la terminan. Aquí son 16 porque el uso se
-- anota a lo sumo una vez por minuto: así nunca corta antes de lo que la app promete.
CREATE OR REPLACE FUNCTION plataforma.sesion_vigente(p_sid uuid)
  RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
  AS $$
  SELECT EXISTS (
    SELECT 1 FROM plataforma.sesiones s
      JOIN plataforma.pertenencias pe ON pe.cuenta_id = s.cuenta_id AND pe.empresa_id = s.empresa_id AND pe.activa
      JOIN plataforma.cuentas c ON c.id = s.cuenta_id AND c.estado <> 'suspendida'
     WHERE s.id = p_sid AND s.revocada_en IS NULL AND s.vence_en > now()
       AND (s.dispositivo_id IS NULL OR s.activa_en > now() - interval '16 minutes')
       AND s.cuenta_id = nullif(current_setting('app.usuario_id', true), '')::uuid
       AND s.empresa_id = nullif(current_setting('app.empresa_id', true), '')::uuid
       AND CASE WHEN s.metodo <> 'otp' THEN NOT plataforma.exige_segundo_factor(s.cuenta_id, s.empresa_id)
                ELSE true END);
$$;
--> statement-breakpoint
-- Lo que usa la guarda desde #203: si la sesión vive, anota el uso (a lo sumo una escritura por minuto) y dice en qué
-- dispositivo compartido está; dos NULL si no es compartido. Si lo marcó otra empresa, el límite vale igual pero su nombre
-- y su sede no se dicen. Ninguna fila: no vive.
CREATE OR REPLACE FUNCTION plataforma.sesion_en_curso(p_sid uuid)
  RETURNS TABLE (sede_dispositivo uuid, dispositivo text)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
BEGIN
  IF NOT plataforma.sesion_vigente(p_sid) THEN RETURN; END IF;
  UPDATE plataforma.sesiones s SET activa_en = now()
   WHERE s.id = p_sid AND s.dispositivo_id IS NOT NULL AND s.activa_en <= now() - interval '1 minute';
  RETURN QUERY SELECT d.sede_id,
      CASE WHEN s.dispositivo_id IS NOT NULL THEN coalesce(d.nombre, 'Dispositivo compartido') END
    FROM plataforma.sesiones s
    LEFT JOIN plataforma.dispositivos d ON d.id = s.dispositivo_id AND d.empresa_id = s.empresa_id
   WHERE s.id = p_sid;
END
$$;
--> statement-breakpoint
-- Igual que en 0012, más el mismo corte por inactividad. Renovar NO cuenta como uso: la app renueva sola.
CREATE OR REPLACE FUNCTION plataforma.rotar_sesion(p_hash bytea, p_nuevo bytea)
  RETURNS TABLE (resultado text, sid uuid, cuenta uuid, empresa uuid, metodo text)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  s plataforma.sesiones%ROWTYPE;
  u plataforma.refresh_usados%ROWTYPE;
BEGIN
  SELECT * INTO s FROM plataforma.sesiones WHERE hash_refresh = p_hash FOR UPDATE;
  IF FOUND THEN
    IF s.revocada_en IS NOT NULL OR s.vence_en <= now() OR s.usada_en <= now() - interval '12 hours'
       OR (s.dispositivo_id IS NOT NULL AND s.activa_en <= now() - interval '16 minutes')
       OR NOT EXISTS (SELECT 1 FROM plataforma.pertenencias pe JOIN plataforma.cuentas c ON c.id = pe.cuenta_id
                       WHERE pe.cuenta_id = s.cuenta_id AND pe.empresa_id = s.empresa_id AND pe.activa
                         AND c.estado <> 'suspendida')
       OR (s.metodo <> 'otp' AND plataforma.exige_segundo_factor(s.cuenta_id, s.empresa_id)) THEN
      RETURN QUERY SELECT 'invalida'::text, NULL::uuid, NULL::uuid, NULL::uuid, NULL::text;
      RETURN;
    END IF;
    INSERT INTO plataforma.refresh_usados (hash, sesion_id) VALUES (p_hash, s.id);
    UPDATE plataforma.sesiones SET hash_refresh = p_nuevo, usada_en = now() WHERE id = s.id;
    RETURN QUERY SELECT 'rotada'::text, s.id, s.cuenta_id, s.empresa_id, s.metodo;
    RETURN;
  END IF;
  SELECT * INTO u FROM plataforma.refresh_usados WHERE hash = p_hash;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'invalida'::text, NULL::uuid, NULL::uuid, NULL::uuid, NULL::text;
  ELSIF u.usado_en > now() - interval '30 seconds' THEN
    RETURN QUERY SELECT 'gracia'::text, NULL::uuid, NULL::uuid, NULL::uuid, NULL::text;
  ELSE
    UPDATE plataforma.sesiones SET revocada_en = now(), motivo_revocacion = 'reuso'
     WHERE id = u.sesion_id AND revocada_en IS NULL;
    RETURN QUERY SELECT 'reuso'::text, u.sesion_id, NULL::uuid, NULL::uuid, NULL::text;
  END IF;
END
$$;
--> statement-breakpoint
DO $$
DECLARE
  f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['administra_sede(uuid)',
    'evento_dispositivo(text, uuid, uuid, text)',
    'apagar_dispositivo(uuid, uuid)',
    'atar_sesion(uuid, bytea)',
    'inscribir_dispositivo(uuid, text, bytea, bytea, uuid)',
    'dispositivos_de_sede(uuid, bytea)',
    'revocar_dispositivo(uuid, uuid, uuid)',
    'sesion_en_curso(uuid)'] LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION plataforma.%s FROM PUBLIC', f);
    EXECUTE format('ALTER FUNCTION plataforma.%s OWNER TO gesthor_identidad', f);
  END LOOP;
END
$$;
--> statement-breakpoint
-- Las internas (administra_sede, evento_dispositivo y apagar_dispositivo) no las ejecuta nadie más que sus pares definer.
GRANT EXECUTE ON FUNCTION plataforma.atar_sesion(uuid, bytea),
  plataforma.inscribir_dispositivo(uuid, text, bytea, bytea, uuid), plataforma.dispositivos_de_sede(uuid, bytea),
  plataforma.revocar_dispositivo(uuid, uuid, uuid) TO gesthor_sesion;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION plataforma.sesion_en_curso(uuid) TO gesthor_app;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA plataforma FROM gesthor_identidad;
--> statement-breakpoint
REVOKE gesthor_identidad FROM CURRENT_USER;
