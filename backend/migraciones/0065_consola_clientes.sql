-- La lista de clientes de la consola (#112, ADR-0005 y ADR-0011): tres lecturas entre hoteles, solo para un operador con
-- su sesión. Compatible con la API anterior: no cambia nada suyo.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
-- Dueño de las lecturas entre hoteles de la consola: solo SELECT, por columna, y siempre dentro de RLS de cada hotel.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gesthor_consola') THEN
    CREATE ROLE gesthor_consola NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOINHERIT;
  END IF;
END $$;
--> statement-breakpoint
-- operador_vigente es de gesthor_identidad: sin ser suyo no se puede dar permiso sobre ella.
GRANT gesthor_consola, gesthor_identidad TO CURRENT_USER;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS nits_registrados_por_fecha
  ON plataforma.nits_registrados (registrado_en, empresa_id);
--> statement-breakpoint
GRANT USAGE ON SCHEMA public, plataforma TO gesthor_consola;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.app_empresa_id(), public.app_sedes() TO gesthor_consola;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION plataforma.operador_vigente(uuid) TO gesthor_consola;
--> statement-breakpoint
GRANT SELECT (empresa_id, registrado_en) ON plataforma.nits_registrados TO gesthor_consola;
--> statement-breakpoint
GRANT SELECT (numero, plan_id, nombre) ON plataforma.oferta_planes TO gesthor_consola;
--> statement-breakpoint
GRANT SELECT (empresa_id, razon_social) ON public.empresas TO gesthor_consola;
--> statement-breakpoint
GRANT SELECT (empresa_id, id, nombre, estado, creada_en) ON public.sedes TO gesthor_consola;
--> statement-breakpoint
GRANT SELECT (empresa_id, oferta_numero, plan_id, estado, vigente_desde, vigente_hasta)
  ON public.ordenes_plan TO gesthor_consola;
--> statement-breakpoint
GRANT SELECT (empresa_id, id, sede_id, modulo, tipo, origen, desde, vence_en, pago_ref)
  ON public.movimientos_derecho TO gesthor_consola;
--> statement-breakpoint
-- La misma política de siempre; solo se suma el rol.
ALTER POLICY aislamiento ON public.empresas
  TO gesthor_app, gesthor_worker, gesthor_lectura, gesthor_identidad, gesthor_consola;
--> statement-breakpoint
ALTER POLICY aislamiento ON public.sedes
  TO gesthor_app, gesthor_worker, gesthor_lectura, gesthor_identidad, gesthor_consola;
--> statement-breakpoint
ALTER POLICY aislamiento ON public.ordenes_plan
  TO gesthor_app, gesthor_worker, gesthor_lectura, gesthor_consola;
--> statement-breakpoint
ALTER POLICY aislamiento ON public.movimientos_derecho
  TO gesthor_app, gesthor_worker, gesthor_lectura, gesthor_consola;
--> statement-breakpoint
GRANT CREATE ON SCHEMA plataforma TO gesthor_consola;
--> statement-breakpoint
-- Una página de hoteles, el más nuevo primero. El cursor es el hotel: la fecha perdería sus microsegundos en el camino.
CREATE OR REPLACE FUNCTION plataforma.hoteles_para_operador(p_sid uuid, p_despues_de uuid, p_cuantos integer)
  RETURNS TABLE (empresa_id uuid, razon_social text, registrado_en timestamptz, sedes jsonb)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  previa_empresa text := coalesce(current_setting('app.empresa_id', true), '');
  n record;
BEGIN
  IF plataforma.operador_vigente(p_sid) IS NOT TRUE THEN
    RAISE EXCEPTION 'hoteles_para_operador: solo para un operador' USING ERRCODE = '42501';
  ELSIF p_cuantos IS NULL OR p_cuantos NOT BETWEEN 1 AND 51 THEN
    RAISE EXCEPTION 'hoteles_para_operador: página fuera de rango' USING ERRCODE = '22023';
  END IF;
  FOR n IN
    SELECT r.empresa_id, r.registrado_en FROM plataforma.nits_registrados r
     WHERE p_despues_de IS NULL OR (r.registrado_en, r.empresa_id) <
           (SELECT u.registrado_en, u.empresa_id FROM plataforma.nits_registrados u
             WHERE u.empresa_id = p_despues_de)
     ORDER BY r.registrado_en DESC, r.empresa_id DESC LIMIT p_cuantos
  LOOP
    PERFORM set_config('app.empresa_id', n.empresa_id::text, true);
    -- Un NIT reservado sin su empresa también sale: si no, la página quedaría corta y taparía a los que siguen.
    RETURN QUERY
      SELECT n.empresa_id, coalesce(e.razon_social, 'Hotel sin datos'), n.registrado_en,
             (SELECT coalesce(jsonb_agg(jsonb_build_object('nombre', s.nombre)
                       ORDER BY s.creada_en, s.id), '[]')
                FROM public.sedes s WHERE s.empresa_id = n.empresa_id AND s.estado = 'activa')
        FROM (SELECT 1) AS una LEFT JOIN public.empresas e ON e.empresa_id = n.empresa_id;
  END LOOP;
  PERFORM set_config('app.empresa_id', previa_empresa, true);
END
$$;
--> statement-breakpoint
-- El plan de cada hotel de una página.
CREATE OR REPLACE FUNCTION plataforma.planes_para_operador(p_sid uuid, p_hoteles uuid[])
  RETURNS TABLE (empresa_id uuid, nombre text, vigente_hasta date)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  previa_empresa text := coalesce(current_setting('app.empresa_id', true), '');
  v_hotel uuid;
BEGIN
  IF plataforma.operador_vigente(p_sid) IS NOT TRUE THEN
    RAISE EXCEPTION 'planes_para_operador: solo para un operador' USING ERRCODE = '42501';
  ELSIF p_hoteles IS NULL OR cardinality(p_hoteles) > 50 THEN
    RAISE EXCEPTION 'planes_para_operador: demasiados hoteles' USING ERRCODE = '22023';
  END IF;
  FOR v_hotel IN SELECT DISTINCT h FROM unnest(p_hoteles) AS h WHERE h IS NOT NULL LOOP
    PERFORM set_config('app.empresa_id', v_hotel::text, true);
    -- La misma elección de «Mi plan» (#82): la última orden pagada con vigencia.
    RETURN QUERY
      SELECT o.empresa_id, p.nombre, o.vigente_hasta FROM public.ordenes_plan o
        JOIN plataforma.oferta_planes p ON p.numero = o.oferta_numero AND p.plan_id = o.plan_id
       WHERE o.empresa_id = v_hotel AND o.estado = 'pagada' AND o.vigente_desde IS NOT NULL
       ORDER BY o.vigente_desde DESC LIMIT 1;
  END LOOP;
  PERFORM set_config('app.empresa_id', previa_empresa, true);
END
$$;
--> statement-breakpoint
-- Lo que puede estar encendido en las sedes activas de cada hotel de una página.
CREATE OR REPLACE FUNCTION plataforma.derechos_para_operador(p_sid uuid, p_hoteles uuid[])
  RETURNS TABLE (empresa_id uuid, sede_id uuid, modulo text, tipo text, origen text,
                 desde timestamptz, vence_en timestamptz, pago_ref text)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  previa_empresa text := coalesce(current_setting('app.empresa_id', true), '');
  previas_sedes text := coalesce(current_setting('app.sedes', true), '');
  v_hotel uuid;
BEGIN
  IF plataforma.operador_vigente(p_sid) IS NOT TRUE THEN
    RAISE EXCEPTION 'derechos_para_operador: solo para un operador' USING ERRCODE = '42501';
  ELSIF p_hoteles IS NULL OR cardinality(p_hoteles) > 50 THEN
    RAISE EXCEPTION 'derechos_para_operador: demasiados hoteles' USING ERRCODE = '22023';
  END IF;
  FOR v_hotel IN SELECT DISTINCT h FROM unnest(p_hoteles) AS h WHERE h IS NOT NULL LOOP
    PERFORM set_config('app.empresa_id', v_hotel::text, true);
    PERFORM set_config('app.sedes', coalesce((SELECT string_agg(s.id::text, ',') FROM public.sedes s
      WHERE s.empresa_id = v_hotel AND s.estado = 'activa'), ''), true);
    -- No decide el estado, que se calcula en un solo lugar (ADR-0011): solo deja fuera lo que ya no puede estar activo.
    -- El día de margen es por el reloj de la API.
    RETURN QUERY
      SELECT m.empresa_id, m.sede_id, m.modulo, m.tipo, m.origen, m.desde, m.vence_en, m.pago_ref
        FROM public.movimientos_derecho m
       WHERE m.empresa_id = v_hotel
         AND (m.tipo = 'revocar' OR m.vence_en IS NULL OR m.vence_en > now() - interval '1 day')
       ORDER BY m.id;
  END LOOP;
  PERFORM set_config('app.sedes', previas_sedes, true);
  PERFORM set_config('app.empresa_id', previa_empresa, true);
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION plataforma.hoteles_para_operador(uuid, uuid, integer),
  plataforma.planes_para_operador(uuid, uuid[]), plataforma.derechos_para_operador(uuid, uuid[]) FROM PUBLIC;
--> statement-breakpoint
ALTER FUNCTION plataforma.hoteles_para_operador(uuid, uuid, integer) OWNER TO gesthor_consola;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION plataforma.hoteles_para_operador(uuid, uuid, integer) TO gesthor_app;
--> statement-breakpoint
ALTER FUNCTION plataforma.planes_para_operador(uuid, uuid[]) OWNER TO gesthor_consola;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION plataforma.planes_para_operador(uuid, uuid[]) TO gesthor_app;
--> statement-breakpoint
ALTER FUNCTION plataforma.derechos_para_operador(uuid, uuid[]) OWNER TO gesthor_consola;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION plataforma.derechos_para_operador(uuid, uuid[]) TO gesthor_app;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA plataforma FROM gesthor_consola;
--> statement-breakpoint
REVOKE gesthor_consola, gesthor_identidad FROM CURRENT_USER;
