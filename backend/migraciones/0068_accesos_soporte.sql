-- Entrar como el hotel con auditoría (#118, ADR-0044). Compatible con la API anterior: solo agrega.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS plataforma.accesos_soporte (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- La sesión con la que el operador lo abrió: si muere, este acceso muere con ella.
  sesion_id uuid NOT NULL REFERENCES plataforma.sesiones (id) ON DELETE CASCADE,
  -- De esa sesión, repetida: sin ella no se puede exigir uno a la vez por persona.
  cuenta_id uuid NOT NULL REFERENCES plataforma.cuentas (id),
  -- El hotel que se mira. El de la sesión es el del operador.
  empresa_id uuid NOT NULL,
  abierto_en timestamptz NOT NULL DEFAULT now(),
  vence_en timestamptz NOT NULL,
  cerrado_en timestamptz,
  CONSTRAINT accesos_soporte_corto CHECK (vence_en > abierto_en AND vence_en <= abierto_en + interval '1 hour'),
  CONSTRAINT accesos_soporte_cierre CHECK (cerrado_en BETWEEN abierto_en AND vence_en)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS accesos_soporte_uno_a_la_vez ON plataforma.accesos_soporte (cuenta_id) WHERE cerrado_en IS NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS accesos_soporte_por_sesion ON plataforma.accesos_soporte (sesion_id);
--> statement-breakpoint
GRANT SELECT, INSERT ON plataforma.accesos_soporte TO gesthor_identidad;
--> statement-breakpoint
GRANT UPDATE (cerrado_en) ON plataforma.accesos_soporte TO gesthor_identidad;
--> statement-breakpoint
GRANT gesthor_identidad TO CURRENT_USER;
--> statement-breakpoint
GRANT CREATE ON SCHEMA plataforma TO gesthor_identidad;
--> statement-breakpoint
-- Interna. Como evento_segundo_factor, con su hora: el fin de uno que venció es cuando venció, no cuando se anotó.
CREATE OR REPLACE FUNCTION plataforma.evento_soporte(p_cuenta uuid, p_empresa uuid, p_tipo text, p_carga jsonb, p_cuando timestamptz)
  RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  previa_empresa text := coalesce(current_setting('app.empresa_id', true), '');
  previo_usuario text := coalesce(current_setting('app.usuario_id', true), '');
  previa_sede text := coalesce(current_setting('app.sede_id', true), '');
BEGIN
  PERFORM set_config('app.empresa_id', p_empresa::text, true), set_config('app.usuario_id', p_cuenta::text, true);
  PERFORM set_config('app.sede_id',
    (SELECT s.id::text FROM public.sedes s WHERE s.empresa_id = p_empresa ORDER BY s.id LIMIT 1), true);
  INSERT INTO plataforma.outbox (tipo, version, carga, ocurrido_en) VALUES (p_tipo, 1, p_carga, p_cuando);
  PERFORM set_config('app.empresa_id', previa_empresa, true), set_config('app.usuario_id', previo_usuario, true),
          set_config('app.sede_id', previa_sede, true);
END
$$;
--> statement-breakpoint
-- Interna. Cierra uno y lo anota en el hotel, una sola vez.
CREATE OR REPLACE FUNCTION plataforma.terminar_soporte(p_id uuid, p_cierre text, p_cuando timestamptz)
  RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  a plataforma.accesos_soporte%ROWTYPE;
BEGIN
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
     OR p_motivo ~ '[\u0001-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]' THEN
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
-- En cada petición. Falso si venció, se cerró, es de otra persona u otro hotel, o quien lo abrió ya no es operador.
CREATE OR REPLACE FUNCTION plataforma.soporte_en_curso(p_id uuid)
  RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  previa_empresa text := coalesce(current_setting('app.empresa_id', true), '');
  v_sesion uuid;
  v_empresa uuid;
  v_vigente boolean;
BEGIN
  SELECT s.id, s.empresa_id INTO v_sesion, v_empresa
    FROM plataforma.accesos_soporte a JOIN plataforma.sesiones s ON s.id = a.sesion_id
   WHERE a.id = p_id AND a.cerrado_en IS NULL AND a.vence_en > now()
     AND a.cuenta_id = nullif(current_setting('app.usuario_id', true), '')::uuid
     AND a.empresa_id = nullif(previa_empresa, '')::uuid;
  IF NOT FOUND THEN RETURN false; END IF;
  PERFORM set_config('app.empresa_id', v_empresa::text, true);
  v_vigente := plataforma.operador_vigente(v_sesion);
  PERFORM set_config('app.empresa_id', previa_empresa, true);
  RETURN v_vigente IS TRUE;
END
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION plataforma.cerrar_soporte(p_sid uuid)
  RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  v_id uuid;
BEGIN
  IF plataforma.operador_vigente(p_sid) IS NOT TRUE THEN
    RAISE EXCEPTION 'cerrar_soporte: solo para un operador' USING ERRCODE = '42501';
  END IF;
  SELECT x.id INTO v_id FROM plataforma.accesos_soporte x
   WHERE x.cuenta_id = nullif(current_setting('app.usuario_id', true), '')::uuid AND x.cerrado_en IS NULL;
  IF FOUND THEN PERFORM plataforma.terminar_soporte(v_id, 'salio', clock_timestamp()); END IF;
END
$$;
--> statement-breakpoint
-- Los que terminaron sin que nadie los cerrara: vencieron, o la sesión o el nombramiento del operador ya no valen.
CREATE OR REPLACE FUNCTION plataforma.terminar_soportes_vencidos(p_lote integer)
  RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  previa_empresa text := coalesce(current_setting('app.empresa_id', true), '');
  previo_usuario text := coalesce(current_setting('app.usuario_id', true), '');
  a record;
  v_vigente boolean;
  v_cuantos integer := 0;
BEGIN
  IF p_lote IS NULL OR p_lote NOT BETWEEN 1 AND 10000 THEN
    RAISE EXCEPTION 'terminar_soportes_vencidos: lote fuera de rango' USING ERRCODE = '22023';
  END IF;
  FOR a IN
    SELECT x.id, x.vence_en, x.cuenta_id, s.id AS sesion, s.empresa_id AS suya, s.revocada_en
      FROM plataforma.accesos_soporte x JOIN plataforma.sesiones s ON s.id = x.sesion_id
     WHERE x.cerrado_en IS NULL ORDER BY x.vence_en LIMIT p_lote FOR UPDATE OF x SKIP LOCKED
  LOOP
    IF a.vence_en <= now() AND (a.revocada_en IS NULL OR a.revocada_en >= a.vence_en) THEN
      PERFORM plataforma.terminar_soporte(a.id, 'vencio', a.vence_en);
    ELSE
      PERFORM set_config('app.empresa_id', a.suya::text, true), set_config('app.usuario_id', a.cuenta_id::text, true);
      v_vigente := plataforma.operador_vigente(a.sesion);
      PERFORM set_config('app.empresa_id', previa_empresa, true), set_config('app.usuario_id', previo_usuario, true);
      CONTINUE WHEN v_vigente;
      PERFORM plataforma.terminar_soporte(a.id, 'sin-sesion', coalesce(a.revocada_en, now()));
    END IF;
    v_cuantos := v_cuantos + 1;
  END LOOP;
  RETURN v_cuantos;
END
$$;
--> statement-breakpoint
ALTER FUNCTION plataforma.evento_soporte(uuid, uuid, text, jsonb, timestamptz) OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.terminar_soporte(uuid, text, timestamptz) OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.abrir_soporte(uuid, uuid, text, text, bytea, bigint, bytea) OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.soporte_en_curso(uuid) OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.cerrar_soporte(uuid) OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.terminar_soportes_vencidos(integer) OWNER TO gesthor_identidad;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA plataforma FROM gesthor_identidad;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION plataforma.evento_soporte(uuid, uuid, text, jsonb, timestamptz),
  plataforma.terminar_soporte(uuid, text, timestamptz),
  plataforma.abrir_soporte(uuid, uuid, text, text, bytea, bigint, bytea), plataforma.soporte_en_curso(uuid),
  plataforma.cerrar_soporte(uuid), plataforma.terminar_soportes_vencidos(integer) FROM PUBLIC;
--> statement-breakpoint
-- Abrir y cerrar, solo la conexión de sesiones; la API de negocio únicamente comprueba.
GRANT EXECUTE ON FUNCTION plataforma.abrir_soporte(uuid, uuid, text, text, bytea, bigint, bytea),
  plataforma.cerrar_soporte(uuid), plataforma.terminar_soportes_vencidos(integer) TO gesthor_sesion;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION plataforma.soporte_en_curso(uuid) TO gesthor_app;
--> statement-breakpoint
REVOKE gesthor_identidad FROM CURRENT_USER;
--> statement-breakpoint
-- Lo que identifica al huésped no se ve en una transacción de soporte, pase lo que pase en la API (Ley 1581, ADR-0015).
DO $$
DECLARE
  tabla text;
BEGIN
  FOREACH tabla IN ARRAY ARRAY['huespedes', 'autorizaciones_huesped', 'responsables_datos', 'firmas_llegada'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS sin_soporte ON public.%I', tabla);
    EXECUTE format($p$CREATE POLICY sin_soporte ON public.%I AS RESTRICTIVE FOR ALL TO gesthor_app
      USING (coalesce(current_setting('app.soporte', true), '') = '')$p$, tabla);
  END LOOP;
END
$$;
