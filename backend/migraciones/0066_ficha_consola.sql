-- La ficha de un cliente en la consola (#112, ADR-0011): el hotel por su identificador, solo para un operador.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
GRANT gesthor_consola TO CURRENT_USER;
--> statement-breakpoint
GRANT CREATE ON SCHEMA plataforma TO gesthor_consola;
--> statement-breakpoint
-- Como empresa_para_operador (0032), sin el NIT: devuelve el mismo hotel si se ha registrado; NULL si no.
CREATE OR REPLACE FUNCTION plataforma.hotel_para_operador(p_sid uuid, p_hotel uuid) RETURNS uuid
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog
  AS $$
BEGIN
  IF plataforma.operador_vigente(p_sid) IS NOT TRUE THEN
    RAISE EXCEPTION 'hotel_para_operador: solo para un operador' USING ERRCODE = '42501';
  END IF;
  RETURN (SELECT n.empresa_id FROM plataforma.nits_registrados n WHERE n.empresa_id = p_hotel);
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION plataforma.hotel_para_operador(uuid, uuid) FROM PUBLIC;
--> statement-breakpoint
ALTER FUNCTION plataforma.hotel_para_operador(uuid, uuid) OWNER TO gesthor_consola;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION plataforma.hotel_para_operador(uuid, uuid) TO gesthor_app;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA plataforma FROM gesthor_consola;
--> statement-breakpoint
REVOKE gesthor_consola FROM CURRENT_USER;
