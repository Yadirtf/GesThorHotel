-- Verificación en dos pasos (#62, ADR-0012). El segundo factor es de la cuenta, no de la empresa: una persona,
-- un teléfono, un secreto. Se exige si la cuenta ya lo tiene, o si en la empresa con la que entra es dueña o
-- administradora. Tablas de plataforma sin RLS (como cuentas): solo las tocan funciones definer de
-- gesthor_identidad. Ninguna función usa SET app.* en su definición (Neon no lo permite): guardan el
-- contexto al entrar y lo devuelven al salir.
--   segundos_factores: el secreto TOTP cifrado de cada cuenta que ya conectó su app (existe = activo).
--   codigos_recuperacion: 10 por cuenta, solo su SHA-256.
--   desafios_acceso: el paso entre la contraseña y el código, de un solo uso, con tope de intentos. El de
--   'inscribir' guarda el secreto nuevo hasta que la persona lo confirma con su primer código.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
GRANT gesthor_identidad TO CURRENT_USER;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS plataforma.segundos_factores (
  cuenta_id uuid PRIMARY KEY REFERENCES plataforma.cuentas (id),
  -- AES-256-GCM: nonce de 12 bytes, 20 del secreto y etiqueta de 16. La llave no vive en la base.
  secreto_cifrado bytea NOT NULL CHECK (length(secreto_cifrado) = 48),
  -- Huella de la llave con la que se cifró: permite rotarla (CLAVE_CIFRADO_IDENTIDAD_ANTERIOR).
  llave text NOT NULL CHECK (llave ~ '^[0-9a-f]{16}$'),
  activado_en timestamptz NOT NULL DEFAULT now(),
  -- Último paso de 30 s aceptado: un código no se usa dos veces (RFC 6238 §5.2).
  ultimo_paso bigint NOT NULL,
  fallos smallint NOT NULL DEFAULT 0 CHECK (fallos BETWEEN 0 AND 1000),
  bloqueado_hasta timestamptz
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS plataforma.codigos_recuperacion (
  cuenta_id uuid NOT NULL REFERENCES plataforma.segundos_factores (cuenta_id) ON DELETE CASCADE,
  indice smallint NOT NULL CHECK (indice BETWEEN 1 AND 10),
  -- SHA-256 de la cuenta y el código normalizado: 80 bits al azar no se adivinan fuera de línea.
  hash bytea NOT NULL CHECK (length(hash) = 32),
  usado_en timestamptz,
  PRIMARY KEY (cuenta_id, indice)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS plataforma.desafios_acceso (
  hash bytea PRIMARY KEY CHECK (length(hash) = 32),
  cuenta_id uuid NOT NULL REFERENCES plataforma.cuentas (id),
  empresa_id uuid NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('verificar', 'inscribir')),
  secreto_cifrado bytea CHECK (length(secreto_cifrado) = 48),
  llave text CHECK (llave ~ '^[0-9a-f]{16}$'),
  intentos smallint NOT NULL DEFAULT 0 CHECK (intentos BETWEEN 0 AND 5),
  creado_en timestamptz NOT NULL DEFAULT now(),
  vence_en timestamptz NOT NULL,
  usado_en timestamptz,
  CONSTRAINT desafios_acceso_vida CHECK (vence_en <= creado_en + interval '15 minutes'),
  CONSTRAINT desafios_acceso_secreto CHECK (
    (tipo = 'inscribir') = (secreto_cifrado IS NOT NULL) AND (secreto_cifrado IS NULL) = (llave IS NULL))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS desafios_acceso_por_vencimiento ON plataforma.desafios_acceso (vence_en);
--> statement-breakpoint
-- Para gastar los desafíos vivos de la cuenta al crear uno nuevo (y para la llave foránea a cuentas).
CREATE INDEX IF NOT EXISTS desafios_acceso_vivos_por_cuenta ON plataforma.desafios_acceso (cuenta_id)
  WHERE usado_en IS NULL;
--> statement-breakpoint
-- Solo lo que usan sus funciones: borrar un segundo factor o sus códigos llega con #62 parte 2.
GRANT SELECT, INSERT, UPDATE ON plataforma.segundos_factores, plataforma.codigos_recuperacion
  TO gesthor_identidad;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON plataforma.desafios_acceso TO gesthor_identidad;
--> statement-breakpoint
GRANT SELECT (cuenta_id) ON public.miembros TO gesthor_identidad;
--> statement-breakpoint
-- Al activar el código se cierran las demás sesiones de la cuenta con este motivo.
ALTER TABLE plataforma.sesiones DROP CONSTRAINT IF EXISTS sesiones_motivo_valido;
--> statement-breakpoint
ALTER TABLE plataforma.sesiones ADD CONSTRAINT sesiones_motivo_valido
  CHECK (motivo_revocacion IN ('cierre', 'reuso', 'todas', 'baja', 'segundo-factor'));
--> statement-breakpoint
GRANT CREATE ON SCHEMA plataforma TO gesthor_identidad;
--> statement-breakpoint
-- Interna: ¿esta cuenta debe dar el código para entrar a esta empresa? Sí si ya conectó su app (vale en todas
-- sus empresas) o si allí es dueña o administradora en alguna sede.
CREATE OR REPLACE FUNCTION plataforma.exige_segundo_factor(p_cuenta uuid, p_empresa uuid)
  RETURNS boolean
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  previa text := coalesce(current_setting('app.empresa_id', true), '');
  exige boolean;
BEGIN
  IF EXISTS (SELECT 1 FROM plataforma.segundos_factores f WHERE f.cuenta_id = p_cuenta) THEN
    RETURN true;
  END IF;
  PERFORM set_config('app.empresa_id', p_empresa::text, true);
  SELECT EXISTS (
    SELECT 1 FROM public.miembros m
     WHERE m.empresa_id = p_empresa AND m.cuenta_id = p_cuenta AND m.estado = 'activo'
       AND (m.es_dueno OR EXISTS (SELECT 1 FROM public.roles_sede r
             WHERE r.empresa_id = m.empresa_id AND r.miembro_id = m.id AND r.rol = 'administrador')))
    INTO exige;
  PERFORM set_config('app.empresa_id', previa, true);
  RETURN exige;
END
$$;
--> statement-breakpoint
-- Igual que en 0005, más una red de la base: nunca abre una sesión de contraseña sola para quien debe dar el
-- código (GT003: la capa de sesión crea entonces un desafío). Solo abre sesiones de contraseña: la de código
-- ('otp') nace únicamente en abrir_sesion_otp, tras un desafío consumido.
CREATE OR REPLACE FUNCTION plataforma.abrir_sesion(
  p_cuenta uuid, p_empresa uuid, p_hash bytea, p_metodo text, p_ip text, p_agente text)
  RETURNS TABLE (sid uuid, empresa uuid)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  v_total integer;
  v_empresa uuid;
BEGIN
  IF p_cuenta IS DISTINCT FROM nullif(current_setting('app.usuario_id', true), '')::uuid THEN
    RAISE EXCEPTION 'abrir_sesion: solo para el usuario del contexto' USING ERRCODE = '42501';
  END IF;
  IF p_metodo IS DISTINCT FROM 'pwd' THEN
    RAISE EXCEPTION 'abrir_sesion: solo sesiones de contraseña' USING ERRCODE = '22023';
  END IF;
  SELECT count(*), (array_agg(pe.empresa_id))[1] INTO v_total, v_empresa
    FROM plataforma.pertenencias pe JOIN plataforma.cuentas c ON c.id = pe.cuenta_id
   WHERE pe.cuenta_id = p_cuenta AND pe.activa AND c.estado <> 'suspendida'
     AND (p_empresa IS NULL OR pe.empresa_id = p_empresa);
  IF v_total = 0 THEN
    RAISE EXCEPTION 'abrir_sesion: sin empresa activa' USING ERRCODE = '42501';
  ELSIF v_total > 1 THEN
    RAISE EXCEPTION 'abrir_sesion: elige empresa' USING ERRCODE = 'GT001';
  END IF;
  IF plataforma.exige_segundo_factor(p_cuenta, v_empresa) THEN
    RAISE EXCEPTION 'abrir_sesion: falta el segundo factor' USING ERRCODE = 'GT003';
  END IF;
  RETURN QUERY INSERT INTO plataforma.sesiones AS s
      (cuenta_id, empresa_id, hash_refresh, metodo, vence_en, ip_aproximada, agente)
    VALUES (p_cuenta, v_empresa, p_hash, p_metodo, now() + interval '30 days', left(p_ip, 64),
            left(p_agente, 200))
    RETURNING s.id, s.empresa_id;
END
$$;
--> statement-breakpoint
-- Igual que en 0005, más: una sesión de contraseña sola de quien ahora debe dar el código ya no se renueva
-- (cubre las abiertas antes de #62 y a quien ascienden a administrador; como mucho dura su token, 10 min).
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
-- Igual que en 0005, más: el token de una sesión de contraseña sola deja de valer en la siguiente petición si la
-- cuenta ahora debe dar el código (la ascienden a administradora o le pasan el hotel), sin esperar sus 10 min.
CREATE OR REPLACE FUNCTION plataforma.sesion_vigente(p_sid uuid)
  RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
  AS $$
  SELECT EXISTS (
    SELECT 1 FROM plataforma.sesiones s
      JOIN plataforma.pertenencias pe ON pe.cuenta_id = s.cuenta_id AND pe.empresa_id = s.empresa_id AND pe.activa
      JOIN plataforma.cuentas c ON c.id = s.cuenta_id AND c.estado <> 'suspendida'
     WHERE s.id = p_sid AND s.revocada_en IS NULL AND s.vence_en > now()
       AND s.cuenta_id = nullif(current_setting('app.usuario_id', true), '')::uuid
       AND s.empresa_id = nullif(current_setting('app.empresa_id', true), '')::uuid
       AND CASE WHEN s.metodo <> 'otp' THEN NOT plataforma.exige_segundo_factor(s.cuenta_id, s.empresa_id)
                ELSE true END);
$$;
--> statement-breakpoint
-- Interna: deja un evento firmado por la cuenta en la empresa del desafío (primera sede) y devuelve el
-- contexto que traía la transacción.
CREATE OR REPLACE FUNCTION plataforma.evento_segundo_factor(p_cuenta uuid, p_empresa uuid, p_tipo text, p_carga jsonb)
  RETURNS void
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  previa_empresa text := coalesce(current_setting('app.empresa_id', true), '');
  previo_usuario text := coalesce(current_setting('app.usuario_id', true), '');
  previa_sede text := coalesce(current_setting('app.sede_id', true), '');
  sede uuid;
BEGIN
  PERFORM set_config('app.empresa_id', p_empresa::text, true);
  SELECT s.id INTO sede FROM public.sedes s WHERE s.empresa_id = p_empresa ORDER BY s.id LIMIT 1;
  PERFORM set_config('app.usuario_id', p_cuenta::text, true), set_config('app.sede_id', sede::text, true);
  INSERT INTO plataforma.outbox (tipo, version, carga, ocurrido_en) VALUES (p_tipo, 1, p_carga, now());
  PERFORM set_config('app.empresa_id', previa_empresa, true), set_config('app.usuario_id', previo_usuario, true),
          set_config('app.sede_id', previa_sede, true);
END
$$;
--> statement-breakpoint
-- Interna: abre la sesión con código (amr 'otp') tras un desafío ya consumido.
CREATE OR REPLACE FUNCTION plataforma.abrir_sesion_otp(
  p_cuenta uuid, p_empresa uuid, p_refresh bytea, p_ip text, p_agente text)
  RETURNS uuid
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  sid uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM plataforma.pertenencias pe JOIN plataforma.cuentas c ON c.id = pe.cuenta_id
                  WHERE pe.cuenta_id = p_cuenta AND pe.empresa_id = p_empresa AND pe.activa
                    AND c.estado <> 'suspendida') THEN
    RETURN NULL;
  END IF;
  INSERT INTO plataforma.sesiones (cuenta_id, empresa_id, hash_refresh, metodo, vence_en, ip_aproximada, agente)
    VALUES (p_cuenta, p_empresa, p_refresh, 'otp', now() + interval '30 days', left(p_ip, 64), left(p_agente, 200))
    RETURNING id INTO sid;
  RETURN sid;
END
$$;
--> statement-breakpoint
-- Tras la contraseña de quien debe dar el código: resuelve la empresa como abrir_sesion y deja un desafío de
-- un solo uso: 'verificar' (5 min) si ya conectó su app; si no, 'inscribir' (15 min) con el secreto nuevo que
-- trae p_cifrado (en 'verificar' se descarta). Devuelve el tipo, la empresa y cuándo vence.
CREATE OR REPLACE FUNCTION plataforma.crear_desafio(
  p_cuenta uuid, p_empresa uuid, p_hash bytea, p_cifrado bytea, p_llave text)
  RETURNS TABLE (tipo text, empresa uuid, vence_en timestamptz)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  v_total integer;
  v_empresa uuid;
  v_inscribir boolean;
  v_vence timestamptz;
BEGIN
  IF p_cuenta IS DISTINCT FROM nullif(current_setting('app.usuario_id', true), '')::uuid THEN
    RAISE EXCEPTION 'crear_desafio: solo para el usuario del contexto' USING ERRCODE = '42501';
  END IF;
  SELECT count(*), (array_agg(pe.empresa_id))[1] INTO v_total, v_empresa
    FROM plataforma.pertenencias pe JOIN plataforma.cuentas c ON c.id = pe.cuenta_id
   WHERE pe.cuenta_id = p_cuenta AND pe.activa AND c.estado <> 'suspendida'
     AND (p_empresa IS NULL OR pe.empresa_id = p_empresa);
  IF v_total = 0 THEN
    RAISE EXCEPTION 'crear_desafio: sin empresa activa' USING ERRCODE = '42501';
  ELSIF v_total > 1 THEN
    RAISE EXCEPTION 'crear_desafio: elige empresa' USING ERRCODE = 'GT001';
  END IF;
  IF NOT plataforma.exige_segundo_factor(p_cuenta, v_empresa) THEN
    RAISE EXCEPTION 'crear_desafio: no hace falta' USING ERRCODE = '42501';
  END IF;
  -- Un solo desafío vivo por cuenta: el nuevo gasta los anteriores, así nadie junta desafíos para repartir
  -- intentos (el freno de la cuenta igual los cuenta todos).
  UPDATE plataforma.desafios_acceso da SET usado_en = now() WHERE da.cuenta_id = p_cuenta AND da.usado_en IS NULL;
  v_inscribir := NOT EXISTS (SELECT 1 FROM plataforma.segundos_factores f WHERE f.cuenta_id = p_cuenta);
  v_vence := now() + CASE WHEN v_inscribir THEN interval '15 minutes' ELSE interval '5 minutes' END;
  INSERT INTO plataforma.desafios_acceso (hash, cuenta_id, empresa_id, tipo, secreto_cifrado, llave, vence_en)
    VALUES (p_hash, p_cuenta, v_empresa, CASE WHEN v_inscribir THEN 'inscribir' ELSE 'verificar' END,
            CASE WHEN v_inscribir THEN p_cifrado END, CASE WHEN v_inscribir THEN p_llave END, v_vence);
  RETURN QUERY SELECT CASE WHEN v_inscribir THEN 'inscribir' ELSE 'verificar' END, v_empresa, v_vence;
END
$$;
--> statement-breakpoint
-- Cuenta un intento sobre un desafío vigente del tipo pedido (5 como mucho) y devuelve lo que Node necesita
-- para comprobar el código: el secreto cifrado (de la cuenta al verificar, del desafío al inscribir), su
-- llave y el último paso usado. Al verificar, el intento también se cuenta en el freno de la cuenta ANTES de
-- comprobar nada y bajo el bloqueo de su fila: así una ráfaga en paralelo (varios desafíos, varias IP) no
-- pasa de 5 intentos. Desde el quinto, cada intento cierra el freno 1, 2, 4… hasta 60 minutos; solo un acierto
-- lo olvida. Con el freno cerrado no cuenta nada: solo dice hasta cuándo. Nada si el desafío no sirve.
CREATE OR REPLACE FUNCTION plataforma.contar_intento_desafio(p_hash bytea, p_tipo text)
  RETURNS TABLE (cuenta uuid, secreto_cifrado bytea, llave text, ultimo_paso bigint, bloqueado_hasta timestamptz)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  d plataforma.desafios_acceso;
  f plataforma.segundos_factores;
BEGIN
  SELECT * INTO d FROM plataforma.desafios_acceso da
   WHERE da.hash = p_hash AND da.tipo = p_tipo AND da.usado_en IS NULL AND da.vence_en > now()
     AND da.intentos < 5
     FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  IF p_tipo = 'inscribir' THEN
    UPDATE plataforma.desafios_acceso da SET intentos = da.intentos + 1 WHERE da.hash = p_hash;
    RETURN QUERY SELECT d.cuenta_id, d.secreto_cifrado, d.llave, NULL::bigint, NULL::timestamptz;
    RETURN;
  END IF;
  SELECT * INTO f FROM plataforma.segundos_factores sf WHERE sf.cuenta_id = d.cuenta_id FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  IF f.bloqueado_hasta > now() THEN
    RETURN QUERY SELECT d.cuenta_id, f.secreto_cifrado, f.llave, f.ultimo_paso, f.bloqueado_hasta;
    RETURN;
  END IF;
  UPDATE plataforma.desafios_acceso da SET intentos = da.intentos + 1 WHERE da.hash = p_hash;
  UPDATE plataforma.segundos_factores sf
     SET fallos = least(sf.fallos + 1, 1000),
         bloqueado_hasta = CASE WHEN sf.fallos + 1 >= 5
           THEN now() + least(60, power(2, least(sf.fallos + 1 - 5, 6)))::int * interval '1 minute' END
   WHERE sf.cuenta_id = d.cuenta_id;
  RETURN QUERY SELECT d.cuenta_id, f.secreto_cifrado, f.llave, f.ultimo_paso, NULL::timestamptz;
END
$$;
--> statement-breakpoint
-- Un código fallado al verificar (el intento ya se contó en contar_intento_desafio): dice hasta cuándo quedó
-- cerrado el freno de la cuenta (null si aún no) y, si quedó cerrado, deja el evento: quien falla el código ya
-- tiene la contraseña. Como cada cierre deja pasar un solo intento, los eventos no se disparan sin tope.
CREATE OR REPLACE FUNCTION plataforma.registrar_fallo_codigo(p_hash bytea)
  RETURNS timestamptz
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  d plataforma.desafios_acceso;
  hasta timestamptz;
BEGIN
  SELECT * INTO d FROM plataforma.desafios_acceso da
   WHERE da.hash = p_hash AND da.tipo = 'verificar' AND da.usado_en IS NULL;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT f.bloqueado_hasta INTO hasta FROM plataforma.segundos_factores f
   WHERE f.cuenta_id = d.cuenta_id AND f.bloqueado_hasta > now();
  IF hasta IS NOT NULL THEN
    PERFORM plataforma.evento_segundo_factor(d.cuenta_id, d.empresa_id, 'identidad.segundo-factor-bloqueado',
      jsonb_build_object('hasta', hasta));
  END IF;
  RETURN hasta;
END
$$;
--> statement-breakpoint
-- Node ya comprobó el código contra el secreto que le dio contar_intento_desafio; aquí, bajo bloqueo, se
-- confirma que el secreto sigue siendo ese, que el paso no se usó antes (ni uno anterior) y que está cerca de
-- la hora de la base. El freno ya se miró y se contó al admitir el intento. Gana una sola petición: la otra no
-- encuentra el desafío.
-- Olvida el freno, gasta el desafío y abre la sesión con código. Nada si algo no cuadra.
CREATE OR REPLACE FUNCTION plataforma.consumir_desafio(
  p_hash bytea, p_cifrado bytea, p_paso bigint, p_refresh bytea, p_ip text, p_agente text)
  RETURNS TABLE (sid uuid, empresa uuid)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  d plataforma.desafios_acceso;
BEGIN
  SELECT * INTO d FROM plataforma.desafios_acceso da
   WHERE da.hash = p_hash AND da.tipo = 'verificar' AND da.usado_en IS NULL AND da.vence_en > now()
     FOR UPDATE;
  IF NOT FOUND OR abs(p_paso - floor(extract(epoch FROM now()) / 30)::bigint) > 2 THEN RETURN; END IF;
  UPDATE plataforma.segundos_factores f SET ultimo_paso = p_paso, fallos = 0, bloqueado_hasta = NULL
   WHERE f.cuenta_id = d.cuenta_id AND f.secreto_cifrado = p_cifrado AND f.ultimo_paso < p_paso;
  IF NOT FOUND THEN RETURN; END IF;
  UPDATE plataforma.desafios_acceso da SET usado_en = now() WHERE da.hash = p_hash;
  RETURN QUERY SELECT plataforma.abrir_sesion_otp(d.cuenta_id, d.empresa_id, p_refresh, p_ip, p_agente),
                      d.empresa_id;
END
$$;
--> statement-breakpoint
-- Entrar con un código de recuperación en vez del de la app: lo gasta (cada uno sirve una vez), olvida el
-- freno, gasta el desafío, abre la sesión y deja un evento con cuántos quedan. Nada si no coincide.
CREATE OR REPLACE FUNCTION plataforma.usar_codigo_recuperacion(
  p_hash bytea, p_codigo bytea, p_refresh bytea, p_ip text, p_agente text)
  RETURNS TABLE (sid uuid, empresa uuid, restantes integer)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  d plataforma.desafios_acceso;
  v_restantes integer;
BEGIN
  SELECT * INTO d FROM plataforma.desafios_acceso da
   WHERE da.hash = p_hash AND da.tipo = 'verificar' AND da.usado_en IS NULL AND da.vence_en > now()
     FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  UPDATE plataforma.codigos_recuperacion c SET usado_en = now()
   WHERE c.cuenta_id = d.cuenta_id AND c.hash = p_codigo AND c.usado_en IS NULL;
  IF NOT FOUND THEN RETURN; END IF;
  UPDATE plataforma.segundos_factores f SET fallos = 0, bloqueado_hasta = NULL WHERE f.cuenta_id = d.cuenta_id;
  UPDATE plataforma.desafios_acceso da SET usado_en = now() WHERE da.hash = p_hash;
  SELECT count(*) INTO v_restantes FROM plataforma.codigos_recuperacion c
   WHERE c.cuenta_id = d.cuenta_id AND c.usado_en IS NULL;
  PERFORM plataforma.evento_segundo_factor(d.cuenta_id, d.empresa_id, 'identidad.codigo-recuperacion-usado',
    jsonb_build_object('restantes', v_restantes));
  RETURN QUERY SELECT plataforma.abrir_sesion_otp(d.cuenta_id, d.empresa_id, p_refresh, p_ip, p_agente),
                      d.empresa_id, v_restantes;
END
$$;
--> statement-breakpoint
-- Confirma la inscripción con el primer código de la app (Node ya lo comprobó contra el secreto del desafío):
-- guarda el secreto en la cuenta con ese paso como el último usado y los 10 códigos de recuperación, gasta el
-- desafío, cierra las demás sesiones de la cuenta (las de solo contraseña ya no deberían seguir) y abre la
-- sesión con código. GT004 si la cuenta ya lo tenía (otra pestaña o petición se adelantó).
CREATE OR REPLACE FUNCTION plataforma.activar_segundo_factor(
  p_hash bytea, p_cifrado bytea, p_paso bigint, p_codigos bytea[], p_refresh bytea, p_ip text, p_agente text)
  RETURNS TABLE (sid uuid, empresa uuid)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  d plataforma.desafios_acceso;
BEGIN
  IF cardinality(p_codigos) IS DISTINCT FROM 10
     OR (SELECT count(DISTINCT c) FROM unnest(p_codigos) c WHERE length(c) = 32) <> 10 THEN
    RAISE EXCEPTION 'activar_segundo_factor: se esperan 10 códigos distintos' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO d FROM plataforma.desafios_acceso da
   WHERE da.hash = p_hash AND da.tipo = 'inscribir' AND da.usado_en IS NULL AND da.vence_en > now()
     AND da.secreto_cifrado = p_cifrado
     FOR UPDATE;
  IF NOT FOUND OR abs(p_paso - floor(extract(epoch FROM now()) / 30)::bigint) > 2 THEN RETURN; END IF;
  INSERT INTO plataforma.segundos_factores (cuenta_id, secreto_cifrado, llave, ultimo_paso)
    VALUES (d.cuenta_id, d.secreto_cifrado, d.llave, p_paso)
    ON CONFLICT (cuenta_id) DO NOTHING;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'activar_segundo_factor: ya está activo' USING ERRCODE = 'GT004';
  END IF;
  INSERT INTO plataforma.codigos_recuperacion (cuenta_id, indice, hash)
    SELECT d.cuenta_id, c.i, c.hash FROM unnest(p_codigos) WITH ORDINALITY AS c (hash, i);
  UPDATE plataforma.desafios_acceso da SET usado_en = now() WHERE da.hash = p_hash;
  UPDATE plataforma.sesiones s SET revocada_en = now(), motivo_revocacion = 'segundo-factor'
   WHERE s.cuenta_id = d.cuenta_id AND s.revocada_en IS NULL;
  PERFORM plataforma.evento_segundo_factor(d.cuenta_id, d.empresa_id, 'identidad.segundo-factor-activado',
    '{}'::jsonb);
  RETURN QUERY SELECT plataforma.abrir_sesion_otp(d.cuenta_id, d.empresa_id, p_refresh, p_ip, p_agente),
                      d.empresa_id;
END
$$;
--> statement-breakpoint
-- Un desafío vencido o usado no sirve para nada: se borra a lo sumo p_lote por llamada, sin esperar bloqueos.
CREATE OR REPLACE FUNCTION plataforma.purgar_desafios(p_lote integer)
  RETURNS integer
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  n integer;
BEGIN
  IF p_lote IS NULL OR p_lote < 1 OR p_lote > 10000 THEN
    RAISE EXCEPTION 'purgar_desafios: lote fuera de rango' USING ERRCODE = '22023';
  END IF;
  DELETE FROM plataforma.desafios_acceso WHERE hash IN (
    SELECT da.hash FROM plataforma.desafios_acceso da WHERE da.vence_en < now()
     LIMIT p_lote FOR UPDATE SKIP LOCKED);
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END
$$;
--> statement-breakpoint
ALTER FUNCTION plataforma.exige_segundo_factor(uuid, uuid) OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.evento_segundo_factor(uuid, uuid, text, jsonb) OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.abrir_sesion_otp(uuid, uuid, bytea, text, text) OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.crear_desafio(uuid, uuid, bytea, bytea, text) OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.contar_intento_desafio(bytea, text) OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.registrar_fallo_codigo(bytea) OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.consumir_desafio(bytea, bytea, bigint, bytea, text, text) OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.usar_codigo_recuperacion(bytea, bytea, bytea, text, text) OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.activar_segundo_factor(bytea, bytea, bigint, bytea[], bytea, text, text)
  OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.purgar_desafios(integer) OWNER TO gesthor_identidad;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA plataforma FROM gesthor_identidad;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION plataforma.exige_segundo_factor(uuid, uuid),
  plataforma.evento_segundo_factor(uuid, uuid, text, jsonb),
  plataforma.abrir_sesion_otp(uuid, uuid, bytea, text, text),
  plataforma.crear_desafio(uuid, uuid, bytea, bytea, text), plataforma.contar_intento_desafio(bytea, text),
  plataforma.registrar_fallo_codigo(bytea), plataforma.consumir_desafio(bytea, bytea, bigint, bytea, text, text),
  plataforma.usar_codigo_recuperacion(bytea, bytea, bytea, text, text),
  plataforma.activar_segundo_factor(bytea, bytea, bigint, bytea[], bytea, text, text),
  plataforma.purgar_desafios(integer) FROM PUBLIC;
--> statement-breakpoint
-- Solo la conexión de sesiones; las tres internas no las ejecuta nadie más que sus pares definer.
GRANT EXECUTE ON FUNCTION plataforma.crear_desafio(uuid, uuid, bytea, bytea, text),
  plataforma.contar_intento_desafio(bytea, text), plataforma.registrar_fallo_codigo(bytea),
  plataforma.consumir_desafio(bytea, bytea, bigint, bytea, text, text),
  plataforma.usar_codigo_recuperacion(bytea, bytea, bytea, text, text),
  plataforma.activar_segundo_factor(bytea, bytea, bigint, bytea[], bytea, text, text),
  plataforma.purgar_desafios(integer) TO gesthor_sesion;
--> statement-breakpoint
REVOKE gesthor_identidad FROM CURRENT_USER;
