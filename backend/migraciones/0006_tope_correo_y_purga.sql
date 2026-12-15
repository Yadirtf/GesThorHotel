-- Endurecer el acceso antes de abrir el registro (#153).
--   plataforma.topes_correo: intentos de inicio de sesión por correo desde cualquier IP (clave SHA-256). Pasado
--   el tope, POST /sesion pide Turnstile en vez de bloquear (tope suave, ADR-0012). Solo gesthor_sesion.
--   plataforma.purgar_sesiones: borra las sesiones vencidas o revocadas hace más de 30 días y sus
--   refresh_usados. SECURITY DEFINER con dueño gesthor_identidad; solo la ejecuta gesthor_sesion.
-- Los frenos y topes olvidados los borra gesthor_sesion directamente: ya tenía DELETE sobre frenos_acceso.
CREATE TABLE IF NOT EXISTS plataforma.topes_correo (
  clave bytea PRIMARY KEY CHECK (length(clave) = 32),
  intentos integer NOT NULL CHECK (intentos BETWEEN 1 AND 100000),
  ultimo_intento timestamptz NOT NULL
);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON plataforma.topes_correo TO gesthor_sesion;
--> statement-breakpoint
-- La purga recorre por fecha: sin índice sería un barrido completo cada vez.
CREATE INDEX IF NOT EXISTS frenos_acceso_por_ultimo_fallo ON plataforma.frenos_acceso (ultimo_fallo);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS topes_correo_por_ultimo_intento ON plataforma.topes_correo (ultimo_intento);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS sesiones_por_uso ON plataforma.sesiones (usada_en);
--> statement-breakpoint
GRANT DELETE ON plataforma.sesiones, plataforma.refresh_usados TO gesthor_identidad;
--> statement-breakpoint
-- Una sesión vence a las 12 h sin uso o a los 30 días (rotar_sesion, 0005). Se guarda 30 días más después de
-- vencer o de revocarse, para que la persona vea sus sesiones recientes y el aviso de reuso. Borra a lo sumo
-- p_lote sesiones por llamada para no retener bloqueos; devuelve cuántas borró.
CREATE OR REPLACE FUNCTION plataforma.purgar_sesiones(p_lote integer)
  RETURNS integer
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  v_ids uuid[];
BEGIN
  IF p_lote IS NULL OR p_lote < 1 OR p_lote > 10000 THEN
    RAISE EXCEPTION 'purgar_sesiones: lote fuera de rango' USING ERRCODE = '22023';
  END IF;
  SELECT coalesce(array_agg(s.id), '{}') INTO v_ids FROM (
    SELECT id FROM plataforma.sesiones
     WHERE revocada_en < now() - interval '30 days'
        OR vence_en < now() - interval '30 days'
        OR usada_en < now() - interval '30 days 12 hours'
     LIMIT p_lote FOR UPDATE SKIP LOCKED) s;
  DELETE FROM plataforma.refresh_usados WHERE sesion_id = ANY (v_ids);
  DELETE FROM plataforma.sesiones WHERE id = ANY (v_ids);
  RETURN cardinality(v_ids);
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION plataforma.purgar_sesiones(integer) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION plataforma.purgar_sesiones(integer) TO gesthor_sesion;
--> statement-breakpoint
-- Mismo cambio de dueño que en 0003 y 0005: membresía y CREATE temporales, quitados al final.
GRANT gesthor_identidad TO CURRENT_USER;
--> statement-breakpoint
GRANT CREATE ON SCHEMA plataforma TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.purgar_sesiones(integer) OWNER TO gesthor_identidad;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA plataforma FROM gesthor_identidad;
--> statement-breakpoint
REVOKE gesthor_identidad FROM CURRENT_USER;
