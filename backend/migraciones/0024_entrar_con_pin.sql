-- Entrar con PIN en un dispositivo compartido (#66, ADR-0012). Tablas de plataforma sin RLS, como sesiones: se leen con la
-- cookie del dispositivo, antes de saber la empresa. Solo las tocan funciones de gesthor_identidad que ejecuta
-- gesthor_sesion. Compatible con la API anterior: solo agrega.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
-- En el orden de la API en marcha (aceptar una invitación, dar de baja, activar la app, revocar un dispositivo), o se
-- bloquean entre sí. Sesiones no se altera: tomarla aquí es justo lo que chocaría.
LOCK TABLE plataforma.cuentas, plataforma.pertenencias, plataforma.segundos_factores IN SHARE ROW EXCLUSIVE MODE;
--> statement-breakpoint
LOCK TABLE plataforma.dispositivos IN ACCESS EXCLUSIVE MODE;
--> statement-breakpoint
GRANT gesthor_identidad TO CURRENT_USER;
--> statement-breakpoint
-- Fallos de PIN en el dispositivo, de cualquier persona, en su ventana de 24 horas.
ALTER TABLE plataforma.dispositivos
  ADD COLUMN IF NOT EXISTS fallos smallint NOT NULL DEFAULT 0 CHECK (fallos BETWEEN 0 AND 20),
  ADD COLUMN IF NOT EXISTS fallos_desde timestamptz NOT NULL DEFAULT now(),
  -- Cuándo se avisó que se agotaron: una vez por ventana.
  ADD COLUMN IF NOT EXISTS agotado_en timestamptz;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS plataforma.pines (
  cuenta_id uuid NOT NULL,
  empresa_id uuid NOT NULL,
  hash text NOT NULL CHECK (hash LIKE '$argon2id$%' AND length(hash) <= 200),
  PRIMARY KEY (cuenta_id, empresa_id),
  FOREIGN KEY (cuenta_id, empresa_id) REFERENCES plataforma.pertenencias (cuenta_id, empresa_id)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS plataforma.frenos_pin (
  dispositivo_id uuid NOT NULL REFERENCES plataforma.dispositivos (id),
  cuenta_id uuid NOT NULL REFERENCES plataforma.cuentas (id),
  fallos smallint NOT NULL CHECK (fallos BETWEEN 0 AND 5),
  desde timestamptz NOT NULL,
  -- Con fecha: solo lo abre entrar con contraseña en este dispositivo o crear otro PIN.
  bloqueado_en timestamptz,
  PRIMARY KEY (dispositivo_id, cuenta_id)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS frenos_pin_por_cuenta ON plataforma.frenos_pin (cuenta_id);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON plataforma.pines, plataforma.frenos_pin TO gesthor_identidad;
--> statement-breakpoint
GRANT CREATE ON SCHEMA plataforma TO gesthor_identidad;
--> statement-breakpoint
-- Interna: quien puede entrar con PIN en esa sede. Nunca un dueño, un administrador (de cualquier sede) ni quien ya
-- conectó la app de códigos. p_miembro NULL: todos.
CREATE OR REPLACE FUNCTION plataforma.personas_con_pin(p_empresa uuid, p_sede uuid, p_miembro uuid)
  RETURNS TABLE (miembro uuid, cuenta uuid, nombre text)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  previa text := coalesce(current_setting('app.empresa_id', true), '');
BEGIN
  PERFORM set_config('app.empresa_id', p_empresa::text, true);
  RETURN QUERY SELECT m.id, m.cuenta_id, c.nombre
    FROM public.roles_sede r
    JOIN public.sedes s ON s.empresa_id = r.empresa_id AND s.id = r.sede_id AND s.estado = 'activa'
    JOIN public.miembros m ON m.empresa_id = r.empresa_id AND m.id = r.miembro_id
     AND m.estado = 'activo' AND NOT m.es_dueno
    JOIN plataforma.pertenencias pe ON pe.cuenta_id = m.cuenta_id AND pe.empresa_id = m.empresa_id AND pe.activa
    JOIN plataforma.cuentas c ON c.id = m.cuenta_id AND c.estado <> 'suspendida'
    JOIN plataforma.pines p ON p.cuenta_id = m.cuenta_id AND p.empresa_id = m.empresa_id
   WHERE r.empresa_id = p_empresa AND r.sede_id = p_sede AND (p_miembro IS NULL OR r.miembro_id = p_miembro)
     AND NOT EXISTS (SELECT 1 FROM plataforma.segundos_factores f WHERE f.cuenta_id = m.cuenta_id)
     AND NOT EXISTS (SELECT 1 FROM public.roles_sede a WHERE a.empresa_id = r.empresa_id
                        AND a.miembro_id = r.miembro_id AND a.rol = 'administrador')
   ORDER BY c.nombre, m.id LIMIT 100;
  PERFORM set_config('app.empresa_id', previa, true);
END
$$;
--> statement-breakpoint
-- Igual que en 0023, más: haber dado la contraseña abre el freno del PIN de esa persona en ese dispositivo.
CREATE OR REPLACE FUNCTION plataforma.atar_sesion(p_sid uuid, p_token bytea) RETURNS boolean
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  v_id uuid;
  v_cuenta uuid;
BEGIN
  SELECT d.id INTO v_id FROM plataforma.dispositivos d
   WHERE d.hash_token = p_token AND d.revocado_en IS NULL AND d.vence_en > now() FOR SHARE;
  IF NOT FOUND THEN RETURN false; END IF;
  UPDATE plataforma.sesiones s SET dispositivo_id = v_id, activa_en = now()
   WHERE s.id = p_sid AND s.revocada_en IS NULL AND s.metodo <> 'pin' RETURNING s.cuenta_id INTO v_cuenta;
  IF NOT FOUND THEN RETURN false; END IF;
  DELETE FROM plataforma.frenos_pin f WHERE f.dispositivo_id = v_id AND f.cuenta_id = v_cuenta;
  RETURN true;
END
$$;
--> statement-breakpoint
-- Quiénes pueden entrar en el dispositivo de la cookie. Una fila con miembro NULL: el dispositivo sirve y no hay nadie.
CREATE OR REPLACE FUNCTION plataforma.personas_del_dispositivo(p_token bytea)
  RETURNS TABLE (dispositivo text, sede text, miembro uuid, nombre text)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  d plataforma.dispositivos;
  v_sede text;
  previa text := coalesce(current_setting('app.empresa_id', true), '');
BEGIN
  SELECT * INTO d FROM plataforma.dispositivos x
   WHERE x.hash_token = p_token AND x.revocado_en IS NULL AND x.vence_en > now();
  IF NOT FOUND THEN RETURN; END IF;
  PERFORM set_config('app.empresa_id', d.empresa_id::text, true);
  SELECT s.nombre INTO v_sede FROM public.sedes s
   WHERE s.empresa_id = d.empresa_id AND s.id = d.sede_id AND s.estado = 'activa';
  PERFORM set_config('app.empresa_id', previa, true);
  IF v_sede IS NULL THEN RETURN; END IF;
  RETURN QUERY SELECT d.nombre, v_sede, p.miembro, p.nombre
    FROM (SELECT 1) uno LEFT JOIN plataforma.personas_con_pin(d.empresa_id, d.sede_id, NULL) p ON true;
END
$$;
--> statement-breakpoint
-- Cuenta el intento ANTES de comprobar el PIN, bajo el bloqueo del dispositivo: una ráfaga no pasa de 5 por persona ni de
-- 20 por dispositivo en 24 h. estado: 'admitido' | 'sin-dispositivo' | 'dispositivo-bloqueado' | 'pide-contrasena'. Con 'admitido' y
-- hash NULL la persona no existe aquí: Node gasta lo mismo y responde igual que a un PIN equivocado.
CREATE OR REPLACE FUNCTION plataforma.contar_intento_pin(p_token bytea, p_miembro uuid)
  RETURNS TABLE (estado text, hash text, hasta timestamptz)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  d plataforma.dispositivos;
  v_cuenta uuid;
  v_dia constant interval := interval '24 hours';
BEGIN
  SELECT * INTO d FROM plataforma.dispositivos x
   WHERE x.hash_token = p_token AND x.revocado_en IS NULL AND x.vence_en > now() FOR UPDATE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'sin-dispositivo'::text, NULL::text, NULL::timestamptz; RETURN; END IF;
  IF d.fallos >= 20 AND d.fallos_desde > now() - v_dia THEN
    RETURN QUERY SELECT 'dispositivo-bloqueado'::text, NULL::text, d.fallos_desde + v_dia; RETURN;
  END IF;
  SELECT p.cuenta INTO v_cuenta FROM plataforma.personas_con_pin(d.empresa_id, d.sede_id, coalesce(p_miembro, d.id)) p;
  IF v_cuenta IS NOT NULL THEN
    INSERT INTO plataforma.frenos_pin AS f (dispositivo_id, cuenta_id, fallos, desde) VALUES (d.id, v_cuenta, 1, now())
      ON CONFLICT (dispositivo_id, cuenta_id) DO UPDATE
        SET fallos = CASE WHEN f.desde <= now() - v_dia THEN 1 ELSE f.fallos + 1 END,
            desde = CASE WHEN f.desde <= now() - v_dia THEN now() ELSE f.desde END
        WHERE f.bloqueado_en IS NULL AND (f.fallos < 5 OR f.desde <= now() - v_dia);
    IF NOT FOUND THEN
      RETURN QUERY SELECT 'pide-contrasena'::text, NULL::text, NULL::timestamptz; RETURN;
    END IF;
  END IF;
  UPDATE plataforma.dispositivos x
     SET fallos = CASE WHEN x.fallos_desde <= now() - v_dia THEN 1 ELSE x.fallos + 1 END,
         fallos_desde = CASE WHEN x.fallos_desde <= now() - v_dia OR x.fallos = 0 THEN now() ELSE x.fallos_desde END
   WHERE x.id = d.id;
  RETURN QUERY SELECT 'admitido'::text,
    (SELECT p.hash FROM plataforma.pines p WHERE p.cuenta_id = v_cuenta AND p.empresa_id = d.empresa_id),
    NULL::timestamptz;
END
$$;
--> statement-breakpoint
-- El PIN no era (el intento ya se contó). true si con este la persona quedó bloqueada. Cada bloqueo, el de la persona y
-- el del dispositivo, deja un solo evento; el del dispositivo no es de nadie: va a nombre del propio dispositivo.
CREATE OR REPLACE FUNCTION plataforma.registrar_fallo_pin(p_token bytea, p_miembro uuid) RETURNS boolean
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  d plataforma.dispositivos;
  v_cuenta uuid;
BEGIN
  SELECT * INTO d FROM plataforma.dispositivos x WHERE x.hash_token = p_token FOR UPDATE;
  IF NOT FOUND OR p_miembro IS NULL THEN RETURN false; END IF;
  IF d.fallos >= 20 AND (d.agotado_en IS NULL OR d.agotado_en < d.fallos_desde) THEN
    UPDATE plataforma.dispositivos x SET agotado_en = now() WHERE x.id = d.id;
    PERFORM set_config('app.empresa_id', d.empresa_id::text, true), set_config('app.usuario_id', d.id::text, true);
    PERFORM plataforma.evento_dispositivo('identidad.pin-agotado', d.id, d.sede_id, d.nombre);
    PERFORM set_config('app.empresa_id', '', true), set_config('app.usuario_id', '', true);
  END IF;
  SELECT p.cuenta INTO v_cuenta FROM plataforma.personas_con_pin(d.empresa_id, d.sede_id, p_miembro) p;
  UPDATE plataforma.frenos_pin f SET bloqueado_en = now()
   WHERE f.dispositivo_id = d.id AND f.cuenta_id = v_cuenta AND f.fallos >= 5 AND f.bloqueado_en IS NULL;
  IF FOUND THEN
    PERFORM set_config('app.empresa_id', d.empresa_id::text, true), set_config('app.usuario_id', v_cuenta::text, true);
    PERFORM plataforma.evento_dispositivo('identidad.pin-bloqueado', d.id, d.sede_id, d.nombre);
    PERFORM set_config('app.empresa_id', '', true), set_config('app.usuario_id', '', true);
  END IF;
  RETURN EXISTS (SELECT 1 FROM plataforma.frenos_pin f
                  WHERE f.dispositivo_id = d.id AND f.cuenta_id = v_cuenta AND f.bloqueado_en IS NOT NULL);
END
$$;
--> statement-breakpoint
-- Node ya comprobó el PIN contra p_hash_pin. Bajo bloqueo se confirma que nada cambió, se devuelve SU intento (los
-- fallos anteriores siguen contando), se cierra la sesión que tenía el navegador y se abre la de esta persona.
CREATE OR REPLACE FUNCTION plataforma.abrir_sesion_pin(
  p_token bytea, p_miembro uuid, p_hash_pin text, p_refresh bytea, p_anterior bytea, p_ip text, p_agente text)
  RETURNS TABLE (sid uuid, cuenta uuid, empresa uuid)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  d plataforma.dispositivos;
  v_cuenta uuid;
  v_sid uuid;
BEGIN
  SELECT * INTO d FROM plataforma.dispositivos x
   WHERE x.hash_token = p_token AND x.revocado_en IS NULL AND x.vence_en > now() FOR UPDATE;
  IF NOT FOUND OR p_miembro IS NULL THEN RETURN; END IF;
  SELECT m.cuenta INTO v_cuenta FROM plataforma.personas_con_pin(d.empresa_id, d.sede_id, p_miembro) m;
  IF NOT FOUND THEN RETURN; END IF;
  -- Una baja en curso espera aquí o se ve: nunca queda una sesión viva de alguien dado de baja.
  PERFORM 1 FROM plataforma.pertenencias pe
   WHERE pe.cuenta_id = v_cuenta AND pe.empresa_id = d.empresa_id AND pe.activa FOR SHARE;
  IF NOT FOUND THEN RETURN; END IF;
  PERFORM 1 FROM plataforma.pines p
   WHERE p.cuenta_id = v_cuenta AND p.empresa_id = d.empresa_id AND p.hash = p_hash_pin FOR SHARE;
  IF NOT FOUND THEN RETURN; END IF;
  UPDATE plataforma.frenos_pin f SET fallos = greatest(f.fallos - 1, 0)
   WHERE f.dispositivo_id = d.id AND f.cuenta_id = v_cuenta AND f.bloqueado_en IS NULL;
  IF NOT FOUND THEN RETURN; END IF;
  UPDATE plataforma.dispositivos x SET fallos = greatest(x.fallos - 1, 0) WHERE x.id = d.id;
  IF p_anterior IS NOT NULL THEN PERFORM plataforma.cerrar_sesion(p_anterior); END IF;
  INSERT INTO plataforma.sesiones AS s (cuenta_id, empresa_id, hash_refresh, metodo, vence_en, ip_aproximada, agente,
                                        dispositivo_id, activa_en)
    VALUES (v_cuenta, d.empresa_id, p_refresh, 'pin', least(now() + interval '12 hours', d.vence_en),
            left(p_ip, 64), left(p_agente, 200), d.id, now())
    RETURNING s.id INTO v_sid;
  RETURN QUERY SELECT v_sid, v_cuenta, d.empresa_id;
END
$$;
--> statement-breakpoint
-- El propio PIN. `disponible`: false para quien entra con código (dueño, administrador o con la app conectada).
CREATE OR REPLACE FUNCTION plataforma.mi_pin() RETURNS TABLE (activo boolean, disponible boolean, hash_contrasena text)
  LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
  SELECT EXISTS (SELECT 1 FROM plataforma.pines p WHERE p.cuenta_id = pe.cuenta_id AND p.empresa_id = pe.empresa_id),
         NOT plataforma.exige_segundo_factor(pe.cuenta_id, pe.empresa_id), c.hash
    FROM plataforma.pertenencias pe JOIN plataforma.cuentas c ON c.id = pe.cuenta_id AND c.estado <> 'suspendida'
   WHERE pe.cuenta_id = nullif(current_setting('app.usuario_id', true), '')::uuid
     AND pe.empresa_id = nullif(current_setting('app.empresa_id', true), '')::uuid AND pe.activa;
$$;
--> statement-breakpoint
-- p_hash NULL lo quita; con hash exige además el de la contraseña que Node acaba de comprobar. Cierra las sesiones de
-- PIN abiertas de esa persona en la empresa.
CREATE OR REPLACE FUNCTION plataforma.guardar_mi_pin(p_hash text, p_hash_contrasena text) RETURNS boolean
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  v_cuenta uuid := nullif(current_setting('app.usuario_id', true), '')::uuid;
  v_empresa uuid := nullif(current_setting('app.empresa_id', true), '')::uuid;
BEGIN
  PERFORM 1 FROM plataforma.pertenencias pe
   WHERE pe.cuenta_id = v_cuenta AND pe.empresa_id = v_empresa AND pe.activa FOR SHARE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF p_hash IS NULL THEN
    DELETE FROM plataforma.pines p WHERE p.cuenta_id = v_cuenta AND p.empresa_id = v_empresa;
    IF NOT FOUND THEN RETURN true; END IF;
  ELSE
    IF plataforma.exige_segundo_factor(v_cuenta, v_empresa) OR NOT EXISTS (
      SELECT 1 FROM plataforma.cuentas c WHERE c.id = v_cuenta AND c.hash = p_hash_contrasena) THEN RETURN false; END IF;
    INSERT INTO plataforma.pines AS p (cuenta_id, empresa_id, hash) VALUES (v_cuenta, v_empresa, p_hash)
      ON CONFLICT (cuenta_id, empresa_id) DO UPDATE SET hash = EXCLUDED.hash;
    DELETE FROM plataforma.frenos_pin f USING plataforma.dispositivos d
     WHERE f.cuenta_id = v_cuenta AND d.id = f.dispositivo_id AND d.empresa_id = v_empresa;
  END IF;
  UPDATE plataforma.sesiones s SET revocada_en = now(), motivo_revocacion = 'todas'
   WHERE s.cuenta_id = v_cuenta AND s.empresa_id = v_empresa AND s.metodo = 'pin' AND s.revocada_en IS NULL;
  PERFORM plataforma.evento_segundo_factor(v_cuenta, v_empresa,
    CASE WHEN p_hash IS NULL THEN 'identidad.pin-quitado' ELSE 'identidad.pin-definido' END, '{}'::jsonb);
  RETURN true;
END
$$;
--> statement-breakpoint
-- Igual que en 0008, más: la baja borra el PIN. Al volver, la persona crea otro.
CREATE OR REPLACE FUNCTION plataforma.sincronizar_pertenencia() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
BEGIN
  UPDATE plataforma.pertenencias SET activa = (NEW.estado = 'activo')
   WHERE cuenta_id = NEW.cuenta_id AND empresa_id = NEW.empresa_id;
  IF NEW.estado <> 'activo' THEN
    DELETE FROM plataforma.pines WHERE cuenta_id = NEW.cuenta_id AND empresa_id = NEW.empresa_id;
    UPDATE plataforma.sesiones SET revocada_en = now(), motivo_revocacion = 'baja'
     WHERE cuenta_id = NEW.cuenta_id AND empresa_id = NEW.empresa_id AND revocada_en IS NULL;
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
-- Quien conecta la app de códigos deja de tener PIN, y al restablecérsela tampoco revive uno que creara a la vez.
CREATE OR REPLACE FUNCTION plataforma.borrar_pin_con_codigo() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
BEGIN
  DELETE FROM plataforma.pines WHERE cuenta_id = coalesce(NEW.cuenta_id, OLD.cuenta_id);
  RETURN NULL;
END
$$;
--> statement-breakpoint
DO $$
DECLARE
  f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['personas_con_pin(uuid, uuid, uuid)', 'borrar_pin_con_codigo()',
    'personas_del_dispositivo(bytea)', 'contar_intento_pin(bytea, uuid)', 'registrar_fallo_pin(bytea, uuid)',
    'abrir_sesion_pin(bytea, uuid, text, bytea, bytea, text, text)', 'mi_pin()', 'guardar_mi_pin(text, text)'] LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION plataforma.%s FROM PUBLIC', f);
    EXECUTE format('ALTER FUNCTION plataforma.%s OWNER TO gesthor_identidad', f);
  END LOOP;
END
$$;
--> statement-breakpoint
-- Las internas (personas_con_pin y borrar_pin_con_codigo) no las ejecuta nadie más que sus pares definer.
GRANT EXECUTE ON FUNCTION plataforma.personas_del_dispositivo(bytea), plataforma.contar_intento_pin(bytea, uuid),
  plataforma.registrar_fallo_pin(bytea, uuid),
  plataforma.abrir_sesion_pin(bytea, uuid, text, bytea, bytea, text, text), plataforma.mi_pin(),
  plataforma.guardar_mi_pin(text, text) TO gesthor_sesion;
--> statement-breakpoint
DROP TRIGGER IF EXISTS borrar_pin_con_codigo ON plataforma.segundos_factores;
--> statement-breakpoint
CREATE TRIGGER borrar_pin_con_codigo AFTER INSERT OR DELETE ON plataforma.segundos_factores
  FOR EACH ROW EXECUTE FUNCTION plataforma.borrar_pin_con_codigo();
--> statement-breakpoint
REVOKE CREATE ON SCHEMA plataforma FROM gesthor_identidad;
--> statement-breakpoint
REVOKE gesthor_identidad FROM CURRENT_USER;
