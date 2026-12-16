-- Endurecimientos de invitaciones (#170).
--   1. ver_invitacion y aceptar_invitacion fijan la empresa del token en el contexto: ahora guardan el valor
--      que traía la transacción y lo devuelven al salir, en vez de dejarlo en ''. Iguales a 0010 salvo eso.
--      No se usa SET en la definición: en Neon el usuario de migraciones no puede fijar parámetros app.* en
--      una función (solo un superusuario). Una prueba revisa que el contexto vuelva intacto.
--   2. plataforma.purgar_invitaciones: retira las invitaciones sin aceptar vencidas antes de la fecha que da
--      el dominio de empresas (30 días después de vencer, RETENCION_VENCIDA_MS) y libera su usuario. Hasta
--      entonces la app la muestra como «Venció» y avisa cuándo se retira.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
GRANT gesthor_identidad TO CURRENT_USER;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION plataforma.ver_invitacion(p_hash bytea)
  RETURNS TABLE (empresa text, nombre text, usuario text, vence_en timestamptz, roles jsonb)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  t plataforma.tokens_invitacion;
  previa text := coalesce(current_setting('app.empresa_id', true), '');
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
  PERFORM set_config('app.empresa_id', previa, true);
END
$$;
--> statement-breakpoint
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
  previa_empresa text := coalesce(current_setting('app.empresa_id', true), '');
  previo_usuario text := coalesce(current_setting('app.usuario_id', true), '');
  previa_sede text := coalesce(current_setting('app.sede_id', true), '');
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
    PERFORM set_config('app.empresa_id', previa_empresa, true);
    RETURN QUERY SELECT 'invalida'::text, NULL::text; RETURN;
  END IF;
  IF p_cuenta_existente IS NOT NULL THEN
    cuenta := p_cuenta_existente;
    IF EXISTS (SELECT 1 FROM plataforma.cuentas c WHERE c.id = cuenta AND c.estado = 'suspendida') THEN
      PERFORM set_config('app.empresa_id', previa_empresa, true);
      RETURN QUERY SELECT 'suspendida'::text, NULL::text; RETURN;
    END IF;
    -- ADR-0012: una cuenta con el correo sin confirmar no se une a otro hotel (podría ser un correo ajeno).
    IF NOT EXISTS (SELECT 1 FROM plataforma.cuentas c WHERE c.id = cuenta AND c.estado = 'activa') THEN
      PERFORM set_config('app.empresa_id', previa_empresa, true);
      RETURN QUERY SELECT 'sin_verificar'::text, NULL::text; RETURN;
    END IF;
    IF EXISTS (SELECT 1 FROM plataforma.pertenencias pe WHERE pe.cuenta_id = cuenta AND pe.empresa_id = t.empresa_id) THEN
      PERFORM set_config('app.empresa_id', previa_empresa, true);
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
  PERFORM set_config('app.empresa_id', previa_empresa, true), set_config('app.usuario_id', previo_usuario, true),
          set_config('app.sede_id', previa_sede, true);
  RETURN QUERY SELECT 'aceptada'::text, usuario_final;
END
$$;
--> statement-breakpoint
-- La purga recorre los enlaces sin usar por fecha de vencimiento.
CREATE INDEX IF NOT EXISTS tokens_invitacion_por_vencimiento ON plataforma.tokens_invitacion (vence_en)
  WHERE usado_en IS NULL;
--> statement-breakpoint
-- Toda invitación pendiente tiene su enlace (emitir_token_invitacion lo reemplaza, retirar_invitacion lo
-- borra al anular): se recorren los enlaces, que no tienen RLS, y se entra a cada empresa con su contexto.
-- Devuelve el contexto que traía la transacción al salir. Orden de bloqueos igual al de anular, reenviar y aceptar (invitación y después enlace): la invitación se
-- toma con SKIP LOCKED y se vuelve a comprobar su vencimiento, porque un reenvío recién confirmado pudo
-- renovarla. Lo ocupado se salta y queda para la vuelta siguiente; nunca espera ni choca.
-- El evento lo firma el sistema (usuario 00000000-0000-0000-0000-000000000000, ADR-0013) en la primera sede
-- de la invitación. Defensa en profundidad: la fecha no puede ser más reciente que 30 días atrás, así una
-- inyección en gesthor_app no retira invitaciones que aún se pueden renovar.
CREATE OR REPLACE FUNCTION plataforma.purgar_invitaciones(p_vencidas_antes timestamptz, p_lote integer)
  RETURNS integer
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  t record;
  inv record;
  n integer := 0;
  previa_empresa text := coalesce(current_setting('app.empresa_id', true), '');
  previo_usuario text := coalesce(current_setting('app.usuario_id', true), '');
  previa_sede text := coalesce(current_setting('app.sede_id', true), '');
BEGIN
  IF p_lote IS NULL OR p_lote < 1 OR p_lote > 10000 THEN
    RAISE EXCEPTION 'purgar_invitaciones: lote fuera de rango' USING ERRCODE = '22023';
  END IF;
  IF p_vencidas_antes IS NULL OR p_vencidas_antes > now() - interval '30 days' THEN
    RAISE EXCEPTION 'purgar_invitaciones: fecha demasiado reciente' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.usuario_id', '00000000-0000-0000-0000-000000000000', true);
  FOR t IN
    SELECT tk.invitacion_id, tk.empresa_id FROM plataforma.tokens_invitacion tk
     WHERE tk.usado_en IS NULL AND tk.vence_en < p_vencidas_antes
     ORDER BY tk.vence_en LIMIT p_lote
  LOOP
    PERFORM set_config('app.empresa_id', t.empresa_id::text, true);
    SELECT i.id, i.roles -> 0 ->> 'sedeId' AS sede INTO inv FROM public.invitaciones i
     WHERE i.empresa_id = t.empresa_id AND i.id = t.invitacion_id AND i.estado = 'pendiente'
       AND i.vence_en < p_vencidas_antes
       FOR UPDATE SKIP LOCKED;
    CONTINUE WHEN NOT FOUND;
    UPDATE public.invitaciones i SET estado = 'anulada'
     WHERE i.empresa_id = t.empresa_id AND i.id = t.invitacion_id;
    PERFORM plataforma.retirar_invitacion(t.invitacion_id);
    PERFORM set_config('app.sede_id', inv.sede, true);
    INSERT INTO plataforma.outbox (tipo, version, carga, ocurrido_en)
      VALUES ('empresas.invitacion-anulada', 1,
              jsonb_build_object('invitacionId', inv.id, 'motivo', 'vencida'), now());
    n := n + 1;
  END LOOP;
  -- Los enlaces ya usados no sirven para nada pasado el mismo plazo: se borran en el mismo lote.
  DELETE FROM plataforma.tokens_invitacion WHERE hash IN (
    SELECT tk.hash FROM plataforma.tokens_invitacion tk
     WHERE tk.usado_en < p_vencidas_antes LIMIT p_lote FOR UPDATE SKIP LOCKED);
  PERFORM set_config('app.empresa_id', previa_empresa, true), set_config('app.usuario_id', previo_usuario, true),
          set_config('app.sede_id', previa_sede, true);
  RETURN n;
END
$$;
--> statement-breakpoint
GRANT CREATE ON SCHEMA plataforma TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.purgar_invitaciones(timestamptz, integer) OWNER TO gesthor_identidad;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA plataforma FROM gesthor_identidad;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION plataforma.purgar_invitaciones(timestamptz, integer) FROM PUBLIC;
--> statement-breakpoint
-- La ejecuta el módulo de empresas con su conexión (gesthor_app), dueño de la regla de los 30 días.
GRANT EXECUTE ON FUNCTION plataforma.purgar_invitaciones(timestamptz, integer) TO gesthor_app;
--> statement-breakpoint
REVOKE gesthor_identidad FROM CURRENT_USER;
