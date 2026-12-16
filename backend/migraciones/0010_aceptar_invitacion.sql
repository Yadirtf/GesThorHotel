-- Ver y aceptar una invitación por su token; inicio de sesión con usuario o correo (#61 parte B, ADR-0013).
-- Todas son de gesthor_identidad y las ejecuta gesthor_sesion, salvo donde se dice. Fijan la empresa del
-- token en el contexto solo mientras trabajan y la borran antes de volver.
GRANT gesthor_identidad TO CURRENT_USER;
--> statement-breakpoint
-- Vista previa de una invitación vigente: hotel, nombre, usuario y sus sedes con rol. Nada si no sirve.
CREATE OR REPLACE FUNCTION plataforma.ver_invitacion(p_hash bytea)
  RETURNS TABLE (empresa text, nombre text, usuario text, vence_en timestamptz, roles jsonb)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  t plataforma.tokens_invitacion;
BEGIN
  SELECT * INTO t FROM plataforma.tokens_invitacion
   WHERE hash = p_hash AND usado_en IS NULL AND tokens_invitacion.vence_en > now();
  IF NOT FOUND THEN RETURN; END IF;
  PERFORM set_config('app.empresa_id', t.empresa_id::text, true);
  RETURN QUERY
    SELECT e.razon_social, i.nombre, i.usuario, i.vence_en,
           (SELECT coalesce(jsonb_agg(jsonb_build_object('sede', s.nombre, 'rol', r.rol) ORDER BY s.nombre), '[]')
              FROM jsonb_to_recordset(i.roles) AS r ("sedeId" uuid, rol text)
              JOIN public.sedes s ON s.empresa_id = i.empresa_id AND s.id = r."sedeId")
      FROM public.invitaciones i JOIN public.empresas e ON e.empresa_id = i.empresa_id
     WHERE i.empresa_id = t.empresa_id AND i.id = t.invitacion_id AND i.estado = 'pendiente';
  PERFORM set_config('app.empresa_id', '', true);
END
$$;
--> statement-breakpoint
-- Acepta en una sola transacción: crea la cuenta (o usa la existente, cuya contraseña ya comprobó la capa de
-- sesión), crea el miembro y sus roles, marca la invitación, quema el token y deja el evento en el outbox.
-- Resultados: aceptada | invalida | ya_miembro | suspendida | sin_verificar.
CREATE OR REPLACE FUNCTION plataforma.aceptar_invitacion(
  p_hash bytea, p_cuenta_nueva uuid, p_nombre text, p_hash_clave text, p_cuenta_existente uuid)
  RETURNS TABLE (resultado text, usuario text)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  t plataforma.tokens_invitacion;
  inv public.invitaciones;
  cuenta uuid;
  miembro uuid := gen_random_uuid();
  usuario_final text;
BEGIN
  IF (p_cuenta_nueva IS NULL) = (p_cuenta_existente IS NULL) THEN
    RAISE EXCEPTION 'aceptar_invitacion: cuenta nueva o existente, una sola' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO t FROM plataforma.tokens_invitacion WHERE hash = p_hash;
  IF NOT FOUND OR t.usado_en IS NOT NULL OR t.vence_en <= now() THEN
    RETURN QUERY SELECT 'invalida'::text, NULL::text; RETURN;
  END IF;
  PERFORM set_config('app.empresa_id', t.empresa_id::text, true);
  -- Mismo orden de bloqueo que anular y reenviar (invitación y luego token): si no, se bloquean mutuamente.
  SELECT * INTO inv FROM public.invitaciones i
   WHERE i.empresa_id = t.empresa_id AND i.id = t.invitacion_id AND i.estado = 'pendiente' FOR UPDATE;
  IF FOUND THEN
    -- Releído con bloqueo: un reenvío lo reemplaza y otra aceptación lo marca usado mientras se esperaba.
    SELECT * INTO t FROM plataforma.tokens_invitacion tk
     WHERE tk.hash = p_hash AND tk.usado_en IS NULL AND tk.vence_en > now() FOR UPDATE;
  END IF;
  IF NOT FOUND THEN
    PERFORM set_config('app.empresa_id', '', true);
    RETURN QUERY SELECT 'invalida'::text, NULL::text; RETURN;
  END IF;
  IF p_cuenta_existente IS NOT NULL THEN
    cuenta := p_cuenta_existente;
    IF EXISTS (SELECT 1 FROM plataforma.cuentas c WHERE c.id = cuenta AND c.estado = 'suspendida') THEN
      PERFORM set_config('app.empresa_id', '', true);
      RETURN QUERY SELECT 'suspendida'::text, NULL::text; RETURN;
    END IF;
    -- ADR-0012: una cuenta con el correo sin confirmar no se une a otro hotel (podría ser un correo ajeno).
    IF NOT EXISTS (SELECT 1 FROM plataforma.cuentas c WHERE c.id = cuenta AND c.estado = 'activa') THEN
      PERFORM set_config('app.empresa_id', '', true);
      RETURN QUERY SELECT 'sin_verificar'::text, NULL::text; RETURN;
    END IF;
    IF EXISTS (SELECT 1 FROM plataforma.pertenencias pe WHERE pe.cuenta_id = cuenta AND pe.empresa_id = t.empresa_id) THEN
      PERFORM set_config('app.empresa_id', '', true);
      RETURN QUERY SELECT 'ya_miembro'::text, NULL::text; RETURN;
    END IF;
    DELETE FROM plataforma.usuarios u WHERE u.invitacion_id = inv.id AND u.empresa_id = t.empresa_id;
  ELSE
    cuenta := p_cuenta_nueva;
    -- Sin correo que verificar: entra con el usuario que le dio el hotel.
    INSERT INTO plataforma.cuentas (id, correo, nombre, hash, estado)
      VALUES (cuenta, NULL, btrim(p_nombre), p_hash_clave, 'activa');
    UPDATE plataforma.usuarios u SET cuenta_id = cuenta, invitacion_id = NULL, empresa_id = NULL
     WHERE u.invitacion_id = inv.id AND u.empresa_id = t.empresa_id
     RETURNING u.usuario INTO usuario_final;
    IF usuario_final IS NULL THEN
      RAISE EXCEPTION 'aceptar_invitacion: la invitación perdió su usuario' USING ERRCODE = '23514';
    END IF;
  END IF;
  PERFORM set_config('app.usuario_id', cuenta::text, true),
          set_config('app.sede_id', (inv.roles -> 0 ->> 'sedeId'), true);
  UPDATE public.invitaciones i SET estado = 'aceptada', miembro_id = miembro, aceptada_en = now()
   WHERE i.empresa_id = inv.empresa_id AND i.id = inv.id;
  INSERT INTO public.miembros (empresa_id, id, cuenta_id) VALUES (inv.empresa_id, miembro, cuenta);
  INSERT INTO public.roles_sede (empresa_id, miembro_id, sede_id, rol)
    SELECT inv.empresa_id, miembro, r."sedeId", r.rol
      FROM jsonb_to_recordset(inv.roles) AS r ("sedeId" uuid, rol text);
  UPDATE plataforma.tokens_invitacion tk SET usado_en = now() WHERE tk.hash = p_hash;
  INSERT INTO plataforma.outbox (tipo, version, carga, ocurrido_en)
    VALUES ('empresas.invitacion-aceptada', 1,
            jsonb_build_object('invitacionId', inv.id, 'miembroId', miembro), now());
  PERFORM set_config('app.empresa_id', '', true), set_config('app.usuario_id', '', true),
          set_config('app.sede_id', '', true);
  RETURN QUERY SELECT 'aceptada'::text, usuario_final;
END
$$;
--> statement-breakpoint
-- El miembro nuevo entra por el registro (dueño fundador con su cuenta nueva) o por una invitación que
-- aceptar_invitacion acaba de marcar: gesthor_app no puede escribir miembro_id ni aceptada_en.
CREATE OR REPLACE FUNCTION plataforma.registrar_pertenencia() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
BEGIN
  IF NOT (
      (NEW.es_dueno
       AND NOT EXISTS (SELECT 1 FROM plataforma.pertenencias WHERE empresa_id = NEW.empresa_id)
       AND EXISTS (SELECT 1 FROM plataforma.cuentas WHERE id = NEW.cuenta_id AND creada_en = now()))
      OR (NOT NEW.es_dueno AND EXISTS (
        SELECT 1 FROM public.invitaciones i
         WHERE i.empresa_id = NEW.empresa_id AND i.miembro_id = NEW.id
           AND i.estado = 'aceptada' AND i.aceptada_en = now()))) THEN
    RAISE EXCEPTION 'miembros: solo el dueño fundador o una invitación aceptada' USING ERRCODE = '42501';
  END IF;
  INSERT INTO plataforma.pertenencias (cuenta_id, empresa_id) VALUES (NEW.cuenta_id, NEW.empresa_id)
    ON CONFLICT DO NOTHING;
  RETURN NULL;
END
$$;
--> statement-breakpoint
-- Toda cuenta nueva pertenece a una empresa y tiene con qué entrar: correo o usuario.
CREATE OR REPLACE FUNCTION plataforma.exigir_pertenencia() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM plataforma.pertenencias WHERE cuenta_id = NEW.id) THEN
    RAISE EXCEPTION 'cuentas: toda cuenta nueva pertenece a una empresa' USING ERRCODE = '42501';
  END IF;
  IF NEW.correo IS NULL AND NOT EXISTS (SELECT 1 FROM plataforma.usuarios WHERE cuenta_id = NEW.id) THEN
    RAISE EXCEPTION 'cuentas: toda cuenta tiene correo o usuario' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
-- Con @ busca por correo; sin @, por usuario. Ambos ya normalizados por la capa de sesión.
CREATE OR REPLACE FUNCTION plataforma.leer_credencial(p_correo text)
  RETURNS TABLE (cuenta uuid, hash text, estado text)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
  AS $$
  SELECT c.id, c.hash, c.estado FROM plataforma.cuentas c
   WHERE strpos(p_correo, '@') > 0 AND c.correo = lower(btrim(p_correo))
  UNION ALL
  SELECT c.id, c.hash, c.estado FROM plataforma.usuarios u JOIN plataforma.cuentas c ON c.id = u.cuenta_id
   WHERE strpos(p_correo, '@') = 0 AND u.usuario = lower(btrim(p_correo));
$$;
--> statement-breakpoint
-- Nombre y con qué entra (correo o usuario) del usuario del contexto, si es miembro activo (gesthor_app).
CREATE OR REPLACE FUNCTION plataforma.mi_cuenta()
  RETURNS TABLE (nombre text, correo text)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
  AS $$
  SELECT c.nombre, coalesce(c.correo, u.usuario) FROM plataforma.cuentas c
    JOIN plataforma.pertenencias pe ON pe.cuenta_id = c.id AND pe.activa
    LEFT JOIN plataforma.usuarios u ON u.cuenta_id = c.id
   WHERE c.id = nullif(current_setting('app.usuario_id', true), '')::uuid
     AND pe.empresa_id = nullif(current_setting('app.empresa_id', true), '')::uuid;
$$;
--> statement-breakpoint
-- Equipo de la empresa del contexto (gesthor_app), con correo o usuario.
CREATE OR REPLACE FUNCTION plataforma.equipo_de_empresa()
  RETURNS TABLE (cuenta_id uuid, nombre text, correo text)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
  AS $$
  SELECT c.id, c.nombre, coalesce(c.correo, u.usuario) FROM plataforma.pertenencias pe
    JOIN plataforma.cuentas c ON c.id = pe.cuenta_id
    LEFT JOIN plataforma.usuarios u ON u.cuenta_id = c.id
   WHERE pe.empresa_id = nullif(current_setting('app.empresa_id', true), '')::uuid;
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION plataforma.reservar_usuario(text, uuid),
  plataforma.emitir_token_invitacion(uuid, bytea, timestamptz), plataforma.retirar_invitacion(uuid),
  plataforma.ver_invitacion(bytea), plataforma.aceptar_invitacion(bytea, uuid, text, text, uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION plataforma.reservar_usuario(text, uuid),
  plataforma.emitir_token_invitacion(uuid, bytea, timestamptz), plataforma.retirar_invitacion(uuid) TO gesthor_app;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION plataforma.ver_invitacion(bytea),
  plataforma.aceptar_invitacion(bytea, uuid, text, text, uuid) TO gesthor_sesion;
--> statement-breakpoint
GRANT CREATE ON SCHEMA plataforma TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.reservar_usuario(text, uuid) OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.emitir_token_invitacion(uuid, bytea, timestamptz) OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.retirar_invitacion(uuid) OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.ver_invitacion(bytea) OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.aceptar_invitacion(bytea, uuid, text, text, uuid) OWNER TO gesthor_identidad;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA plataforma FROM gesthor_identidad;
--> statement-breakpoint
REVOKE gesthor_identidad FROM CURRENT_USER;
