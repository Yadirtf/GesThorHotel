-- Gestionar la verificación en dos pasos (#176): ver su estado, generar códigos de recuperación nuevos, cambiar
-- de celular y que un dueño la restablezca a alguien de su empresa. Todo con la conexión de sesiones
-- (gesthor_sesion), con la cuenta y la empresa del contexto (app.usuario_id, app.empresa_id) que fija la capa
-- de sesión desde el token: ninguna función recibe la cuenta de quien actúa.
--   Reautenticar = contraseña + código de la app (o uno de recuperación), contado en el mismo freno de la cuenta
--   que el inicio de sesión, antes de comprobar nada.
--   Cambiar de celular = desafío 'reinscribir' (15 min) con el secreto nuevo; la app anterior sirve hasta
--   confirmar con el primer código de la nueva.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
GRANT gesthor_identidad TO CURRENT_USER;
--> statement-breakpoint
ALTER TABLE plataforma.desafios_acceso DROP CONSTRAINT IF EXISTS desafios_acceso_tipo_check;
--> statement-breakpoint
ALTER TABLE plataforma.desafios_acceso ADD CONSTRAINT desafios_acceso_tipo_check
  CHECK (tipo IN ('verificar', 'inscribir', 'reinscribir'));
--> statement-breakpoint
ALTER TABLE plataforma.desafios_acceso DROP CONSTRAINT IF EXISTS desafios_acceso_secreto;
--> statement-breakpoint
ALTER TABLE plataforma.desafios_acceso ADD CONSTRAINT desafios_acceso_secreto CHECK (
  (tipo IN ('inscribir', 'reinscribir')) = (secreto_cifrado IS NOT NULL)
  AND (secreto_cifrado IS NULL) = (llave IS NULL));
--> statement-breakpoint
-- Restablecer borra el factor; sus códigos se van en cascada (ON DELETE CASCADE, como dueño de la tabla).
GRANT DELETE ON plataforma.segundos_factores TO gesthor_identidad;
--> statement-breakpoint
GRANT CREATE ON SCHEMA plataforma TO gesthor_identidad;
--> statement-breakpoint
-- Estado de la verificación de quien tiene la sesión, si es miembro activo de la empresa del contexto.
-- `exigida`: su rol allí la exige (dueño o administrador), para explicar por qué no se puede quitar.
CREATE OR REPLACE FUNCTION plataforma.mi_segundo_factor()
  RETURNS TABLE (activa boolean, activado_en timestamptz, codigos_restantes integer, exigida boolean)
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  v_cuenta uuid := nullif(current_setting('app.usuario_id', true), '')::uuid;
  v_empresa uuid := nullif(current_setting('app.empresa_id', true), '')::uuid;
  f plataforma.segundos_factores;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM plataforma.pertenencias pe
                  WHERE pe.cuenta_id = v_cuenta AND pe.empresa_id = v_empresa AND pe.activa) THEN
    RETURN;
  END IF;
  SELECT * INTO f FROM plataforma.segundos_factores sf WHERE sf.cuenta_id = v_cuenta;
  RETURN QUERY SELECT f.cuenta_id IS NOT NULL, f.activado_en,
    (SELECT count(*)::int FROM plataforma.codigos_recuperacion c WHERE c.cuenta_id = v_cuenta AND c.usado_en IS NULL),
    EXISTS (SELECT 1 FROM public.miembros m
             WHERE m.empresa_id = v_empresa AND m.cuenta_id = v_cuenta AND m.estado = 'activo'
               AND (m.es_dueno OR EXISTS (SELECT 1 FROM public.roles_sede r
                     WHERE r.empresa_id = m.empresa_id AND r.miembro_id = m.id AND r.rol = 'administrador')));
END
$$;
--> statement-breakpoint
-- Primer paso de reautenticar: con el freno de la cuenta abierto cuenta el intento (como al entrar: desde el
-- quinto cierra 1, 2, 4… hasta 60 minutos) y devuelve lo que Node necesita para comprobar contraseña y código.
-- Con el freno cerrado no cuenta nada: solo dice hasta cuándo. Nada si la cuenta no tiene verificación.
CREATE OR REPLACE FUNCTION plataforma.contar_reautenticacion()
  RETURNS TABLE (secreto_cifrado bytea, llave text, ultimo_paso bigint, bloqueado_hasta timestamptz, hash text)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  v_cuenta uuid := nullif(current_setting('app.usuario_id', true), '')::uuid;
  v_empresa uuid := nullif(current_setting('app.empresa_id', true), '')::uuid;
  f plataforma.segundos_factores;
  v_hash text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM plataforma.pertenencias pe
                  WHERE pe.cuenta_id = v_cuenta AND pe.empresa_id = v_empresa AND pe.activa) THEN
    RETURN;
  END IF;
  SELECT * INTO f FROM plataforma.segundos_factores sf WHERE sf.cuenta_id = v_cuenta FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT c.hash INTO v_hash FROM plataforma.cuentas c WHERE c.id = v_cuenta;
  IF f.bloqueado_hasta > now() THEN
    RETURN QUERY SELECT f.secreto_cifrado, f.llave, f.ultimo_paso, f.bloqueado_hasta, v_hash;
    RETURN;
  END IF;
  UPDATE plataforma.segundos_factores sf
     SET fallos = least(sf.fallos + 1, 1000),
         bloqueado_hasta = CASE WHEN sf.fallos + 1 >= 5
           THEN now() + least(60, power(2, least(sf.fallos + 1 - 5, 6)))::int * interval '1 minute' END
   WHERE sf.cuenta_id = v_cuenta;
  RETURN QUERY SELECT f.secreto_cifrado, f.llave, f.ultimo_paso, NULL::timestamptz, v_hash;
END
$$;
--> statement-breakpoint
-- Reautenticar falló (el intento ya se contó): hasta cuándo quedó cerrado el freno y, si se cerró, el evento.
CREATE OR REPLACE FUNCTION plataforma.registrar_fallo_reautenticacion()
  RETURNS timestamptz
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  v_cuenta uuid := nullif(current_setting('app.usuario_id', true), '')::uuid;
  v_empresa uuid := nullif(current_setting('app.empresa_id', true), '')::uuid;
  hasta timestamptz;
BEGIN
  SELECT f.bloqueado_hasta INTO hasta FROM plataforma.segundos_factores f
   WHERE f.cuenta_id = v_cuenta AND f.bloqueado_hasta > now();
  IF hasta IS NOT NULL AND v_empresa IS NOT NULL THEN
    PERFORM plataforma.evento_segundo_factor(v_cuenta, v_empresa, 'identidad.segundo-factor-bloqueado',
      jsonb_build_object('hasta', hasta));
  END IF;
  RETURN hasta;
END
$$;
--> statement-breakpoint
-- Interna: Node ya comprobó contraseña y código con lo que dio contar_reautenticacion; aquí, bajo el bloqueo del
-- factor, se confirma que la contraseña no cambió y que el código vale: el de la app (mismo secreto, paso
-- nuevo y cerca de la hora) o uno de recuperación sin usar, que se gasta. Si vale, olvida el freno.
CREATE OR REPLACE FUNCTION plataforma.probar_reautenticacion(
  p_cuenta uuid, p_hash text, p_cifrado bytea, p_paso bigint, p_codigo bytea)
  RETURNS boolean
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
BEGIN
  PERFORM 1 FROM plataforma.segundos_factores f WHERE f.cuenta_id = p_cuenta FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM plataforma.cuentas c WHERE c.id = p_cuenta AND c.hash = p_hash) THEN
    RETURN false;
  END IF;
  IF p_codigo IS NOT NULL THEN
    UPDATE plataforma.codigos_recuperacion c SET usado_en = now()
     WHERE c.cuenta_id = p_cuenta AND c.hash = p_codigo AND c.usado_en IS NULL;
    IF NOT FOUND THEN RETURN false; END IF;
    UPDATE plataforma.segundos_factores f SET fallos = 0, bloqueado_hasta = NULL WHERE f.cuenta_id = p_cuenta;
    RETURN true;
  END IF;
  IF p_paso IS NULL OR abs(p_paso - floor(extract(epoch FROM now()) / 30)::bigint) > 2 THEN RETURN false; END IF;
  UPDATE plataforma.segundos_factores f SET ultimo_paso = p_paso, fallos = 0, bloqueado_hasta = NULL
   WHERE f.cuenta_id = p_cuenta AND f.secreto_cifrado = p_cifrado AND f.ultimo_paso < p_paso;
  RETURN FOUND;
END
$$;
--> statement-breakpoint
-- Diez códigos de recuperación nuevos: los anteriores dejan de servir (se reescriben en su mismo índice).
CREATE OR REPLACE FUNCTION plataforma.regenerar_codigos(
  p_hash text, p_cifrado bytea, p_paso bigint, p_codigo bytea, p_codigos bytea[])
  RETURNS boolean
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  v_cuenta uuid := nullif(current_setting('app.usuario_id', true), '')::uuid;
  v_empresa uuid := nullif(current_setting('app.empresa_id', true), '')::uuid;
BEGIN
  IF cardinality(p_codigos) IS DISTINCT FROM 10
     OR (SELECT count(DISTINCT c) FROM unnest(p_codigos) c WHERE length(c) = 32) <> 10 THEN
    RAISE EXCEPTION 'regenerar_codigos: se esperan 10 códigos distintos' USING ERRCODE = '22023';
  END IF;
  IF NOT plataforma.probar_reautenticacion(v_cuenta, p_hash, p_cifrado, p_paso, p_codigo) THEN
    RETURN false;
  END IF;
  INSERT INTO plataforma.codigos_recuperacion AS c (cuenta_id, indice, hash)
    SELECT v_cuenta, n.i, n.hash FROM unnest(p_codigos) WITH ORDINALITY AS n (hash, i)
    ON CONFLICT (cuenta_id, indice) DO UPDATE SET hash = EXCLUDED.hash, usado_en = NULL;
  PERFORM plataforma.evento_segundo_factor(v_cuenta, v_empresa, 'identidad.codigos-recuperacion-regenerados',
    '{}'::jsonb);
  RETURN true;
END
$$;
--> statement-breakpoint
-- Empieza el cambio de celular: reautentica, gasta los desafíos vivos de la cuenta y deja uno 'reinscribir' de
-- 15 minutos con el secreto nuevo (cifrado con la llave vigente). Devuelve cuándo vence; null si no reautenticó.
CREATE OR REPLACE FUNCTION plataforma.iniciar_cambio_celular(
  p_hash text, p_cifrado bytea, p_paso bigint, p_codigo bytea, p_desafio bytea, p_nuevo bytea, p_llave text)
  RETURNS timestamptz
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  v_cuenta uuid := nullif(current_setting('app.usuario_id', true), '')::uuid;
  v_empresa uuid := nullif(current_setting('app.empresa_id', true), '')::uuid;
  v_vence timestamptz := now() + interval '15 minutes';
BEGIN
  -- Mismo orden de bloqueo que 0012 (desafío y luego factor): sin esto, un login en curso puede trabarse con él.
  PERFORM 1 FROM plataforma.desafios_acceso da WHERE da.cuenta_id = v_cuenta AND da.usado_en IS NULL
    ORDER BY da.hash FOR UPDATE;
  IF NOT plataforma.probar_reautenticacion(v_cuenta, p_hash, p_cifrado, p_paso, p_codigo) THEN
    RETURN NULL;
  END IF;
  UPDATE plataforma.desafios_acceso da SET usado_en = now() WHERE da.cuenta_id = v_cuenta AND da.usado_en IS NULL;
  INSERT INTO plataforma.desafios_acceso (hash, cuenta_id, empresa_id, tipo, secreto_cifrado, llave, vence_en)
    VALUES (p_desafio, v_cuenta, v_empresa, 'reinscribir', p_nuevo, p_llave, v_vence);
  RETURN v_vence;
END
$$;
--> statement-breakpoint
-- Cuenta un intento (5 como mucho) sobre el cambio de celular de quien tiene la sesión y devuelve el secreto
-- nuevo para comprobar el primer código. Nada si el desafío no es suyo, de esta empresa o ya no sirve.
CREATE OR REPLACE FUNCTION plataforma.contar_intento_reinscripcion(p_desafio bytea)
  RETURNS TABLE (secreto_cifrado bytea, llave text)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  d plataforma.desafios_acceso;
BEGIN
  SELECT * INTO d FROM plataforma.desafios_acceso da
   WHERE da.hash = p_desafio AND da.tipo = 'reinscribir' AND da.usado_en IS NULL AND da.vence_en > now()
     AND da.intentos < 5
     AND da.cuenta_id = nullif(current_setting('app.usuario_id', true), '')::uuid
     AND da.empresa_id = nullif(current_setting('app.empresa_id', true), '')::uuid
     FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  UPDATE plataforma.desafios_acceso da SET intentos = da.intentos + 1 WHERE da.hash = p_desafio;
  RETURN QUERY SELECT d.secreto_cifrado, d.llave;
END
$$;
--> statement-breakpoint
-- Termina el cambio de celular (Node ya comprobó el primer código contra el secreto nuevo): el secreto nuevo
-- reemplaza al anterior, con ese paso como el último usado, y se cierran las demás sesiones de la cuenta
-- (menos p_sid, la de quien lo hace). Los códigos de recuperación se conservan. false si algo no cuadra.
CREATE OR REPLACE FUNCTION plataforma.confirmar_cambio_celular(
  p_desafio bytea, p_nuevo bytea, p_paso bigint, p_sid uuid)
  RETURNS boolean
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  d plataforma.desafios_acceso;
  v_cerradas integer;
BEGIN
  SELECT * INTO d FROM plataforma.desafios_acceso da
   WHERE da.hash = p_desafio AND da.tipo = 'reinscribir' AND da.usado_en IS NULL AND da.vence_en > now()
     AND da.secreto_cifrado = p_nuevo
     AND da.cuenta_id = nullif(current_setting('app.usuario_id', true), '')::uuid
     AND da.empresa_id = nullif(current_setting('app.empresa_id', true), '')::uuid
     FOR UPDATE;
  IF NOT FOUND OR abs(p_paso - floor(extract(epoch FROM now()) / 30)::bigint) > 2 THEN RETURN false; END IF;
  -- UPDATE y no INSERT: si un dueño la restableció mientras tanto, no revive.
  UPDATE plataforma.segundos_factores f
     SET secreto_cifrado = d.secreto_cifrado, llave = d.llave, ultimo_paso = p_paso,
         fallos = 0, bloqueado_hasta = NULL
   WHERE f.cuenta_id = d.cuenta_id;
  IF NOT FOUND THEN RETURN false; END IF;
  UPDATE plataforma.desafios_acceso da SET usado_en = now() WHERE da.hash = p_desafio;
  UPDATE plataforma.sesiones s SET revocada_en = now(), motivo_revocacion = 'segundo-factor'
   WHERE s.cuenta_id = d.cuenta_id AND s.revocada_en IS NULL AND s.id IS DISTINCT FROM p_sid;
  GET DIAGNOSTICS v_cerradas = ROW_COUNT;
  PERFORM plataforma.evento_segundo_factor(d.cuenta_id, d.empresa_id, 'identidad.segundo-factor-cambiado',
    jsonb_build_object('sesionesCerradas', v_cerradas));
  RETURN true;
END
$$;
--> statement-breakpoint
-- Un dueño activo de la empresa del contexto restablece la verificación de otro miembro de ella (que perdió su
-- celular y sus códigos): borra su factor y sus códigos, gasta sus desafíos y cierra todas sus sesiones; al
-- entrar con su contraseña conectará la app de nuevo. Solo cuentas que no pertenecen a otra empresa (ni
-- inactivas): el dueño de otro hotel no consintió. Antes reautentica al dueño. Devuelve:
-- 'ok' | 'sin-permiso' | 'no-encontrado' | 'a-si-mismo' | 'compartida' | 'sin-verificacion' | 'reautenticacion'.
CREATE OR REPLACE FUNCTION plataforma.restablecer_segundo_factor(
  p_miembro uuid, p_hash text, p_cifrado bytea, p_paso bigint, p_codigo bytea)
  RETURNS text
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  v_actor uuid := nullif(current_setting('app.usuario_id', true), '')::uuid;
  v_empresa uuid := nullif(current_setting('app.empresa_id', true), '')::uuid;
  v_objetivo uuid;
  v_exigida boolean;
  v_error text;
BEGIN
  IF v_empresa IS NULL OR NOT EXISTS (SELECT 1 FROM public.miembros m
                  WHERE m.empresa_id = v_empresa AND m.cuenta_id = v_actor AND m.es_dueno AND m.estado = 'activo') THEN
    RETURN 'sin-permiso';
  END IF;
  SELECT m.cuenta_id,
         m.estado = 'activo' AND (m.es_dueno OR EXISTS (SELECT 1 FROM public.roles_sede r
            WHERE r.empresa_id = v_empresa AND r.miembro_id = m.id AND r.rol = 'administrador'))
    INTO v_objetivo, v_exigida
    FROM public.miembros m WHERE m.empresa_id = v_empresa AND m.id = p_miembro;
  -- Solo a quien su rol se la exige (activo, dueño o administrador): a los demás, quitarla los dejaría
  -- entrando solo con contraseña, sin que nadie se lo pida de nuevo.
  v_error := CASE
    WHEN v_objetivo IS NULL THEN 'no-encontrado'
    WHEN v_objetivo = v_actor THEN 'a-si-mismo'
    WHEN EXISTS (SELECT 1 FROM plataforma.pertenencias pe
                  WHERE pe.cuenta_id = v_objetivo AND pe.empresa_id <> v_empresa) THEN 'compartida'
    WHEN NOT v_exigida
      OR NOT EXISTS (SELECT 1 FROM plataforma.segundos_factores f WHERE f.cuenta_id = v_objetivo)
      THEN 'sin-verificacion'
  END;
  IF v_error IS NOT NULL THEN
    -- El dueño sí se reautenticó (Node ya lo comprobó): un objetivo que no sirve no es un intento fallido suyo
    -- y no debe cerrarle el freno (el mismo de entrar). Se confirma la prueba aquí, sin gastar el código.
    UPDATE plataforma.segundos_factores f SET fallos = 0, bloqueado_hasta = NULL
     WHERE f.cuenta_id = v_actor AND f.secreto_cifrado = p_cifrado
       AND EXISTS (SELECT 1 FROM plataforma.cuentas c WHERE c.id = v_actor AND c.hash = p_hash)
       AND CASE WHEN p_codigo IS NOT NULL
             THEN EXISTS (SELECT 1 FROM plataforma.codigos_recuperacion cr
                           WHERE cr.cuenta_id = v_actor AND cr.hash = p_codigo AND cr.usado_en IS NULL)
             ELSE p_paso IS NOT NULL AND f.ultimo_paso < p_paso
               AND abs(p_paso - floor(extract(epoch FROM now()) / 30)::bigint) <= 2
           END;
    RETURN v_error;
  END IF;
  -- Orden fijo de bloqueo, como en 0012: desafíos del objetivo y luego los dos factores por cuenta_id.
  PERFORM 1 FROM plataforma.desafios_acceso da WHERE da.cuenta_id = v_objetivo AND da.usado_en IS NULL
    ORDER BY da.hash FOR UPDATE;
  PERFORM 1 FROM plataforma.segundos_factores f WHERE f.cuenta_id IN (v_actor, v_objetivo)
    ORDER BY f.cuenta_id FOR UPDATE;
  IF NOT plataforma.probar_reautenticacion(v_actor, p_hash, p_cifrado, p_paso, p_codigo) THEN
    RETURN 'reautenticacion';
  END IF;
  DELETE FROM plataforma.segundos_factores f WHERE f.cuenta_id = v_objetivo;
  -- Otro dueño lo restableció justo antes: un solo evento.
  IF NOT FOUND THEN RETURN 'sin-verificacion'; END IF;
  UPDATE plataforma.desafios_acceso da SET usado_en = now() WHERE da.cuenta_id = v_objetivo AND da.usado_en IS NULL;
  UPDATE plataforma.sesiones s SET revocada_en = now(), motivo_revocacion = 'segundo-factor'
   WHERE s.cuenta_id = v_objetivo AND s.revocada_en IS NULL;
  PERFORM plataforma.evento_segundo_factor(v_actor, v_empresa, 'identidad.segundo-factor-restablecido',
    jsonb_build_object('miembroId', p_miembro));
  RETURN 'ok';
END
$$;
--> statement-breakpoint
ALTER FUNCTION plataforma.mi_segundo_factor() OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.contar_reautenticacion() OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.registrar_fallo_reautenticacion() OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.probar_reautenticacion(uuid, text, bytea, bigint, bytea) OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.regenerar_codigos(text, bytea, bigint, bytea, bytea[]) OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.iniciar_cambio_celular(text, bytea, bigint, bytea, bytea, bytea, text)
  OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.contar_intento_reinscripcion(bytea) OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.confirmar_cambio_celular(bytea, bytea, bigint, uuid) OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.restablecer_segundo_factor(uuid, text, bytea, bigint, bytea) OWNER TO gesthor_identidad;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA plataforma FROM gesthor_identidad;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION plataforma.mi_segundo_factor(), plataforma.contar_reautenticacion(),
  plataforma.registrar_fallo_reautenticacion(),
  plataforma.probar_reautenticacion(uuid, text, bytea, bigint, bytea),
  plataforma.regenerar_codigos(text, bytea, bigint, bytea, bytea[]),
  plataforma.iniciar_cambio_celular(text, bytea, bigint, bytea, bytea, bytea, text),
  plataforma.contar_intento_reinscripcion(bytea), plataforma.confirmar_cambio_celular(bytea, bytea, bigint, uuid),
  plataforma.restablecer_segundo_factor(uuid, text, bytea, bigint, bytea) FROM PUBLIC;
--> statement-breakpoint
-- Solo la conexión de sesiones; probar_reautenticacion es interna (la llaman sus pares definer).
GRANT EXECUTE ON FUNCTION plataforma.mi_segundo_factor(), plataforma.contar_reautenticacion(),
  plataforma.registrar_fallo_reautenticacion(),
  plataforma.regenerar_codigos(text, bytea, bigint, bytea, bytea[]),
  plataforma.iniciar_cambio_celular(text, bytea, bigint, bytea, bytea, bytea, text),
  plataforma.contar_intento_reinscripcion(bytea), plataforma.confirmar_cambio_celular(bytea, bytea, bigint, uuid),
  plataforma.restablecer_segundo_factor(uuid, text, bytea, bigint, bytea) TO gesthor_sesion;
--> statement-breakpoint
REVOKE gesthor_identidad FROM CURRENT_USER;
