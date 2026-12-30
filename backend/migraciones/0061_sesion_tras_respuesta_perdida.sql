-- La sesión sobrevive a una respuesta perdida al renovarla (#282, ADR-0040). La API anterior sigue funcionando.
--   rotacion: cuántas veces se renovó; viaja en el token que se emite al renovar.
--   hash_anterior: la última cookie que se sabe que el navegador tuvo.
--   confirmada: ya llegó una petición con el token de la rotación vigente, así que la respuesta no se perdió.
--   refresh_usados.rotacion_perdida: la rotación que se dio por perdida al recuperar; si su token aparece, hay dos navegadores.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE plataforma.sesiones
  ADD COLUMN IF NOT EXISTS rotacion integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS hash_anterior bytea CHECK (length(hash_anterior) = 32),
  ADD COLUMN IF NOT EXISTS confirmada boolean NOT NULL DEFAULT false;
--> statement-breakpoint
ALTER TABLE plataforma.refresh_usados ADD COLUMN IF NOT EXISTS rotacion_perdida integer;
--> statement-breakpoint
GRANT UPDATE (rotacion, hash_anterior, confirmada) ON plataforma.sesiones TO gesthor_identidad;
--> statement-breakpoint
GRANT gesthor_identidad TO CURRENT_USER;
--> statement-breakpoint
GRANT CREATE ON SCHEMA plataforma TO gesthor_identidad;
--> statement-breakpoint
-- Se borra y se crea en la misma transacción porque ahora también devuelve la rotación.
DROP FUNCTION IF EXISTS plataforma.rotar_sesion(bytea, bytea);
--> statement-breakpoint
-- De 0023, más la recuperación: una cookie ya usada vuelve a servir si la que la reemplazó nunca se usó, durante una hora.
CREATE FUNCTION plataforma.rotar_sesion(p_hash bytea, p_nuevo bytea)
  RETURNS TABLE (resultado text, sid uuid, cuenta uuid, empresa uuid, metodo text, rotacion integer)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  s plataforma.sesiones%ROWTYPE;
  u plataforma.refresh_usados%ROWTYPE;
  v_recupera boolean := false;
BEGIN
  SELECT * INTO s FROM plataforma.sesiones WHERE hash_refresh = p_hash FOR UPDATE;
  IF NOT FOUND THEN
    SELECT * INTO u FROM plataforma.refresh_usados WHERE hash = p_hash;
    IF NOT FOUND THEN
      RETURN QUERY SELECT 'invalida'::text, NULL::uuid, NULL::uuid, NULL::uuid, NULL::text, NULL::integer;
      RETURN;
    END IF;
    -- Bajo bloqueo: de varias que lleguen a la vez con la misma cookie, solo una recupera la sesión.
    SELECT * INTO s FROM plataforma.sesiones WHERE id = u.sesion_id FOR UPDATE;
    v_recupera := s.hash_anterior IS NOT DISTINCT FROM p_hash AND NOT s.confirmada
      AND u.usado_en > now() - interval '1 hour';
    -- También tras recuperar: otra pestaña pudo pedir con la misma cookie antes de que llegara la nueva.
    IF u.usado_en > now() - interval '30 seconds'
       OR (s.hash_anterior IS NOT DISTINCT FROM p_hash AND s.usada_en > now() - interval '30 seconds') THEN
      RETURN QUERY SELECT 'gracia'::text, NULL::uuid, NULL::uuid, NULL::uuid, NULL::text, NULL::integer;
      RETURN;
    END IF;
    IF NOT v_recupera THEN
      UPDATE plataforma.sesiones SET revocada_en = now(), motivo_revocacion = 'reuso'
       WHERE id = s.id AND revocada_en IS NULL;
      RETURN QUERY SELECT 'reuso'::text, s.id, NULL::uuid, NULL::uuid, NULL::text, NULL::integer;
      RETURN;
    END IF;
  END IF;
  IF s.revocada_en IS NOT NULL OR s.vence_en <= now() OR s.usada_en <= now() - interval '12 hours'
     OR (s.dispositivo_id IS NOT NULL AND s.activa_en <= now() - interval '16 minutes')
     OR NOT EXISTS (SELECT 1 FROM plataforma.pertenencias pe JOIN plataforma.cuentas c ON c.id = pe.cuenta_id
                     WHERE pe.cuenta_id = s.cuenta_id AND pe.empresa_id = s.empresa_id AND pe.activa
                       AND c.estado <> 'suspendida')
     OR (s.metodo <> 'otp' AND plataforma.exige_segundo_factor(s.cuenta_id, s.empresa_id)) THEN
    RETURN QUERY SELECT 'invalida'::text, NULL::uuid, NULL::uuid, NULL::uuid, NULL::text, NULL::integer;
    RETURN;
  END IF;
  -- La que deja de valer queda como usada: si aparece después, alguien más la tenía.
  INSERT INTO plataforma.refresh_usados (hash, sesion_id, rotacion_perdida)
    VALUES (s.hash_refresh, s.id, CASE WHEN v_recupera THEN s.rotacion END);
  UPDATE plataforma.sesiones SET hash_refresh = p_nuevo, usada_en = now(), confirmada = false,
         rotacion = s.rotacion + 1,
         hash_anterior = CASE WHEN v_recupera THEN s.hash_anterior ELSE p_hash END
   WHERE id = s.id;
  RETURN QUERY SELECT 'rotada'::text, s.id, s.cuenta_id, s.empresa_id, s.metodo, s.rotacion + 1;
END
$$;
--> statement-breakpoint
-- La de 0029, más lo que dice el token de su rotación. Con la vigente, confirma que la respuesta llegó. Con una que se dio
-- por perdida, hay dos navegadores con la misma sesión: se cierra. Sin rotación (token de entrada o anterior), no cambia nada.
CREATE OR REPLACE FUNCTION plataforma.sesion_en_curso(p_sid uuid, p_cuenta_uso boolean, p_rotacion integer)
  RETURNS TABLE (sede_dispositivo uuid, dispositivo text)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  -- Solo la sesión de la cuenta del contexto: nadie confirma ni cierra la de otra persona por aquí.
  v_cuenta uuid := nullif(current_setting('app.usuario_id', true), '')::uuid;
BEGIN
  IF p_rotacion IS NOT NULL THEN
    UPDATE plataforma.sesiones s SET confirmada = true
     WHERE s.id = p_sid AND s.cuenta_id = v_cuenta AND s.rotacion = p_rotacion AND NOT s.confirmada;
    UPDATE plataforma.sesiones s SET revocada_en = now(), motivo_revocacion = 'reuso'
     WHERE s.id = p_sid AND s.cuenta_id = v_cuenta AND s.revocada_en IS NULL
       AND p_rotacion < s.rotacion
       AND EXISTS (SELECT 1 FROM plataforma.refresh_usados u
                    WHERE u.sesion_id = s.id AND u.rotacion_perdida = p_rotacion);
  END IF;
  RETURN QUERY SELECT e.sede_dispositivo, e.dispositivo FROM plataforma.sesion_en_curso(p_sid, p_cuenta_uso) e;
END
$$;
--> statement-breakpoint
-- Cierra la sesión también con una cookie ya usada, sin límite de tiempo: quien sale tras perder la respuesta debe quedar
-- fuera. Son dos sentencias para ver la cookie que otra pestaña acaba de cambiar. Una vieja que no era la última es un reuso.
CREATE OR REPLACE FUNCTION plataforma.cerrar_sesion(p_hash bytea)
  RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
BEGIN
  UPDATE plataforma.sesiones SET revocada_en = now(), motivo_revocacion = 'cierre'
   WHERE revocada_en IS NULL AND hash_refresh = p_hash;
  IF FOUND THEN RETURN; END IF;
  UPDATE plataforma.sesiones s SET revocada_en = now(),
         motivo_revocacion = CASE WHEN s.hash_anterior IS NOT DISTINCT FROM p_hash
                                    OR u.usado_en > now() - interval '30 seconds' THEN 'cierre' ELSE 'reuso' END
    FROM plataforma.refresh_usados u
   WHERE u.hash = p_hash AND s.id = u.sesion_id AND s.revocada_en IS NULL;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION plataforma.rotar_sesion(bytea, bytea),
  plataforma.sesion_en_curso(uuid, boolean, integer) FROM PUBLIC;
--> statement-breakpoint
ALTER FUNCTION plataforma.rotar_sesion(bytea, bytea) OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.sesion_en_curso(uuid, boolean, integer) OWNER TO gesthor_identidad;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION plataforma.rotar_sesion(bytea, bytea) TO gesthor_sesion;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION plataforma.sesion_en_curso(uuid, boolean, integer) TO gesthor_app;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA plataforma FROM gesthor_identidad;
--> statement-breakpoint
REVOKE gesthor_identidad FROM CURRENT_USER;
