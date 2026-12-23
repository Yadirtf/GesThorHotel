-- Hasta dónde llega quien arma su plan (#83, ADR-0022): cuántas veces por día se llegó a cada paso, y nada más. No es de
-- ningún hotel ni de ninguna persona, así que va en plataforma y sin RLS. A lo sumo cinco filas por día: no se purga.
-- Compatible con la API anterior: solo agrega.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gesthor_conversion') THEN
    CREATE ROLE gesthor_conversion NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOINHERIT;
  END IF;
END
$$;
--> statement-breakpoint
-- operador_vigente es de gesthor_identidad: sin ser suyo, quien migra no puede dar permiso sobre ella.
GRANT gesthor_conversion, gesthor_identidad TO CURRENT_USER;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS plataforma.conversion_diaria (
  -- El día en Colombia.
  dia date NOT NULL,
  paso text NOT NULL CHECK (paso IN
    ('armador-abierto', 'armador-precio', 'armador-cuenta', 'armador-whatsapp', 'cuenta-creada')),
  veces integer NOT NULL CHECK (veces > 0),
  PRIMARY KEY (dia, paso)
);
--> statement-breakpoint
GRANT CREATE ON SCHEMA plataforma TO gesthor_conversion;
--> statement-breakpoint
GRANT USAGE ON SCHEMA plataforma TO gesthor_conversion;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE (veces) ON plataforma.conversion_diaria TO gesthor_conversion;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION plataforma.operador_vigente(uuid) TO gesthor_conversion;
--> statement-breakpoint
-- Cualquiera puede sumar uno. Todos suman en la misma fila: quien no la consigue enseguida se va sin contar, para no
-- quedarse con una conexión que necesita un hotel.
CREATE OR REPLACE FUNCTION plataforma.contar_paso(p_paso text)
  RETURNS void LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = pg_catalog SET lock_timeout = '200ms'
  AS $$
  INSERT INTO plataforma.conversion_diaria AS c (dia, paso, veces)
    VALUES ((now() AT TIME ZONE 'America/Bogota')::date, p_paso, 1)
    ON CONFLICT (dia, paso) DO UPDATE SET veces = c.veces + 1;
$$;
--> statement-breakpoint
-- Los totales de los últimos días, contando hoy. Solo para un operador.
CREATE OR REPLACE FUNCTION plataforma.leer_conversion(p_sid uuid, p_dias integer)
  RETURNS TABLE (paso text, veces bigint)
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog
  AS $$
BEGIN
  IF plataforma.operador_vigente(p_sid) IS NOT TRUE THEN
    RAISE EXCEPTION 'leer_conversion: solo para un operador' USING ERRCODE = '42501';
  ELSIF p_dias IS NULL OR p_dias NOT IN (7, 30, 90) THEN
    RAISE EXCEPTION 'leer_conversion: periodo inválido' USING ERRCODE = '22023';
  END IF;
  RETURN QUERY SELECT c.paso, sum(c.veces) FROM plataforma.conversion_diaria c
    WHERE c.dia > (now() AT TIME ZONE 'America/Bogota')::date - p_dias GROUP BY c.paso;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION plataforma.contar_paso(text), plataforma.leer_conversion(uuid, integer) FROM PUBLIC;
--> statement-breakpoint
ALTER FUNCTION plataforma.contar_paso(text) OWNER TO gesthor_conversion;
--> statement-breakpoint
ALTER FUNCTION plataforma.leer_conversion(uuid, integer) OWNER TO gesthor_conversion;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION plataforma.contar_paso(text), plataforma.leer_conversion(uuid, integer) TO gesthor_app;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA plataforma FROM gesthor_conversion;
--> statement-breakpoint
REVOKE gesthor_conversion, gesthor_identidad FROM CURRENT_USER;
