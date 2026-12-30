-- Precisiones del acceso de soporte (#118, ADR-0044), antes de que la API lo abra por primera vez.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
GRANT gesthor_identidad TO CURRENT_USER;
--> statement-breakpoint
GRANT CREATE ON SCHEMA plataforma TO gesthor_identidad;
--> statement-breakpoint
-- Si la sesión con que se abrió se cerró antes, ahí dejó de servir, lo anote quien lo anote.
CREATE OR REPLACE FUNCTION plataforma.terminar_soporte(p_id uuid, p_cierre text, p_cuando timestamptz)
  RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  a plataforma.accesos_soporte%ROWTYPE;
  v_revocada timestamptz;
BEGIN
  SELECT s.revocada_en INTO v_revocada
    FROM plataforma.accesos_soporte x JOIN plataforma.sesiones s ON s.id = x.sesion_id WHERE x.id = p_id;
  IF v_revocada < p_cuando THEN
    p_cuando := v_revocada;
    p_cierre := 'sin-sesion';
  END IF;
  UPDATE plataforma.accesos_soporte x
     SET cerrado_en = greatest(x.abierto_en, least(x.vence_en, p_cuando))
   WHERE x.id = p_id AND x.cerrado_en IS NULL RETURNING x.* INTO a;
  IF NOT FOUND THEN RETURN; END IF;
  PERFORM plataforma.evento_soporte(a.cuenta_id, a.empresa_id, 'identidad.soporte-terminado',
    jsonb_build_object('accesoId', a.id, 'cierre',
      -- Ya había vencido aunque nadie lo hubiera anotado.
      CASE WHEN a.cerrado_en >= a.vence_en THEN 'vencio' ELSE p_cierre END), a.cerrado_en);
END
$$;
--> statement-breakpoint
-- El motivo tampoco puede llevar rellenos que cuentan como letra y no se dibujan.
CREATE OR REPLACE FUNCTION plataforma.abrir_soporte(p_sid uuid, p_hotel uuid, p_motivo text,
    p_hash text, p_cifrado bytea, p_paso bigint, p_codigo bytea)
  RETURNS TABLE (resultado text, acceso uuid, hotel text, vence timestamptz)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  v_cuenta uuid := nullif(current_setting('app.usuario_id', true), '')::uuid;
  previa_empresa text := coalesce(current_setting('app.empresa_id', true), '');
  v_hotel text;
  v_id uuid;
  v_anterior uuid;
  v_ahora timestamptz;
BEGIN
  IF plataforma.operador_vigente(p_sid) IS NOT TRUE THEN
    RAISE EXCEPTION 'abrir_soporte: solo para un operador' USING ERRCODE = '42501';
  -- Lo lee el hotel y no se puede borrar: ni en blanco, ni con saltos o marcas que cambien cómo se lee.
  ELSIF p_motivo IS NULL OR length(btrim(p_motivo)) > 200 OR length(regexp_replace(p_motivo, '[^[:alnum:]]', '', 'g')) < 10
     OR p_motivo ~ '[\u0001-\u001f\u007f-\u009f\u115f\u1160\u200b-\u200f\u2028-\u202e\u2060-\u2069\u3164\ufeff\uffa0]' THEN
    RAISE EXCEPTION 'abrir_soporte: falta el motivo' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.empresa_id', coalesce(p_hotel::text, ''), true);
  SELECT e.razon_social INTO v_hotel FROM public.empresas e WHERE e.empresa_id = p_hotel;
  PERFORM set_config('app.empresa_id', previa_empresa, true);
  IF v_hotel IS NULL THEN
    RETURN QUERY SELECT 'hotel'::text, NULL::uuid, NULL::text, NULL::timestamptz;
    RETURN;
  END IF;
  -- Toma la fila del segundo factor: dos aperturas de la misma persona van una tras otra.
  IF plataforma.probar_reautenticacion(v_cuenta, p_hash, p_cifrado, p_paso, p_codigo) IS NOT TRUE THEN
    RETURN QUERY SELECT 'reautenticacion'::text, NULL::uuid, NULL::text, NULL::timestamptz;
    RETURN;
  END IF;
  v_ahora := clock_timestamp();
  SELECT x.id INTO v_anterior FROM plataforma.accesos_soporte x WHERE x.cuenta_id = v_cuenta AND x.cerrado_en IS NULL;
  IF FOUND THEN PERFORM plataforma.terminar_soporte(v_anterior, 'otro', v_ahora - interval '1 millisecond'); END IF;
  INSERT INTO plataforma.accesos_soporte AS x (sesion_id, cuenta_id, empresa_id, abierto_en, vence_en)
    VALUES (p_sid, v_cuenta, p_hotel, v_ahora, v_ahora + interval '30 minutes') RETURNING x.id INTO v_id;
  PERFORM plataforma.evento_soporte(v_cuenta, p_hotel, 'identidad.soporte-iniciado',
    jsonb_build_object('accesoId', v_id, 'motivo', btrim(p_motivo)), v_ahora);
  RETURN QUERY SELECT 'abierto'::text, v_id, v_hotel, v_ahora + interval '30 minutes';
END
$$;
--> statement-breakpoint
DROP FUNCTION IF EXISTS plataforma.cerrar_soporte(uuid);
--> statement-breakpoint
-- Con p_acceso, solo ese: una salida que llega tarde no cierra el que se abrió después. NULL: el que esté abierto.
CREATE OR REPLACE FUNCTION plataforma.cerrar_soporte(p_sid uuid, p_acceso uuid)
  RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  v_id uuid;
BEGIN
  IF plataforma.operador_vigente(p_sid) IS NOT TRUE THEN
    RAISE EXCEPTION 'cerrar_soporte: solo para un operador' USING ERRCODE = '42501';
  END IF;
  SELECT x.id INTO v_id FROM plataforma.accesos_soporte x
   WHERE x.cuenta_id = nullif(current_setting('app.usuario_id', true), '')::uuid AND x.cerrado_en IS NULL
     AND (p_acceso IS NULL OR x.id = p_acceso);
  IF FOUND THEN PERFORM plataforma.terminar_soporte(v_id, 'salio', clock_timestamp()); END IF;
END
$$;
--> statement-breakpoint
ALTER FUNCTION plataforma.cerrar_soporte(uuid, uuid) OWNER TO gesthor_identidad;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA plataforma FROM gesthor_identidad;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION plataforma.cerrar_soporte(uuid, uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION plataforma.cerrar_soporte(uuid, uuid) TO gesthor_sesion;
--> statement-breakpoint
REVOKE gesthor_identidad FROM CURRENT_USER;
