-- Pruebas y regalos de módulos desde la consola (#74, ADR-0011). Compatible con la API anterior: ninguna ruta suya
-- escribe pruebas ni regalos.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
GRANT gesthor_identidad TO CURRENT_USER;
--> statement-breakpoint
-- La genera la consola en cada envío: repetirlo no da el módulo dos veces.
ALTER TABLE public.movimientos_derecho ADD COLUMN IF NOT EXISTS solicitud_id uuid;
--> statement-breakpoint
ALTER TABLE public.movimientos_derecho DROP CONSTRAINT IF EXISTS movimientos_derecho_solicitud;
--> statement-breakpoint
ALTER TABLE public.movimientos_derecho ADD CONSTRAINT movimientos_derecho_solicitud
  CHECK ((tipo = 'otorgar' AND origen <> 'suscripcion') = (solicitud_id IS NOT NULL)) NOT VALID;
--> statement-breakpoint
ALTER TABLE public.movimientos_derecho VALIDATE CONSTRAINT movimientos_derecho_solicitud;
--> statement-breakpoint
-- Cada solicitud es de una sola sede. Dentro de la sede la ordena el bloqueo y la compara el dominio.
ALTER TABLE public.movimientos_derecho DROP CONSTRAINT IF EXISTS movimientos_derecho_solicitud_en_una_sede;
--> statement-breakpoint
ALTER TABLE public.movimientos_derecho ADD CONSTRAINT movimientos_derecho_solicitud_en_una_sede
  EXCLUDE USING gist (empresa_id WITH =, solicitud_id WITH =, sede_id WITH <>) WHERE (solicitud_id IS NOT NULL);
--> statement-breakpoint
-- Una prueba por módulo y hotel, en cualquiera de sus sedes, aunque después se apague. El NIT ya es único.
CREATE UNIQUE INDEX IF NOT EXISTS movimientos_derecho_prueba_unica
  ON public.movimientos_derecho (empresa_id, modulo) WHERE tipo = 'otorgar' AND origen = 'prueba';
--> statement-breakpoint
GRANT INSERT (solicitud_id) ON public.movimientos_derecho TO gesthor_app;
--> statement-breakpoint
GRANT CREATE ON SCHEMA plataforma TO gesthor_identidad;
--> statement-breakpoint
GRANT SELECT (nit, empresa_id) ON plataforma.nits_registrados TO gesthor_identidad;
--> statement-breakpoint
-- El hotel de un NIT exacto, solo para un operador con su sesión. NULL: ese NIT no se ha registrado.
CREATE OR REPLACE FUNCTION plataforma.empresa_para_operador(p_sid uuid, p_nit text)
  RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog
  AS $$
BEGIN
  IF plataforma.operador_vigente(p_sid) IS NOT TRUE THEN
    RAISE EXCEPTION 'empresa_para_operador: solo para un operador' USING ERRCODE = '42501';
  END IF;
  RETURN (SELECT n.empresa_id FROM plataforma.nits_registrados n WHERE n.nit = p_nit);
END
$$;
--> statement-breakpoint
-- Aunque el código se equivoque, un hotel no se da módulos a sí mismo.
CREATE OR REPLACE FUNCTION plataforma.exigir_operador_en_cortesia() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM plataforma.operadores o WHERE o.cuenta_id = NEW.actor_id) THEN
    RAISE EXCEPTION 'cortesia: solo la da un operador' USING ERRCODE = '42501';
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION plataforma.empresa_para_operador(uuid, text),
  plataforma.exigir_operador_en_cortesia() FROM PUBLIC;
--> statement-breakpoint
-- AFTER: los CHECK responden primero, con su propio código.
DROP TRIGGER IF EXISTS exigir_operador ON public.movimientos_derecho;
--> statement-breakpoint
CREATE TRIGGER exigir_operador AFTER INSERT ON public.movimientos_derecho FOR EACH ROW
  WHEN (NEW.tipo = 'otorgar' AND NEW.origen IN ('prueba', 'regalo'))
  EXECUTE FUNCTION plataforma.exigir_operador_en_cortesia();
--> statement-breakpoint
ALTER FUNCTION plataforma.empresa_para_operador(uuid, text) OWNER TO gesthor_identidad;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION plataforma.empresa_para_operador(uuid, text) TO gesthor_app;
--> statement-breakpoint
ALTER FUNCTION plataforma.exigir_operador_en_cortesia() OWNER TO gesthor_identidad;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA plataforma FROM gesthor_identidad;
--> statement-breakpoint
REVOKE gesthor_identidad FROM CURRENT_USER;
