-- El estado del día de cada habitación (#81, ADR-0018): sucia, limpia, inspeccionada o fuera de servicio. Va aparte de
-- `habitaciones.estado`, que dice si está en el inventario. Sin fila vale «sucia»: nadie afirma una limpieza que no vio.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.estados_habitacion (
  empresa_id uuid NOT NULL,
  sede_id uuid NOT NULL,
  habitacion_id uuid NOT NULL,
  estado text NOT NULL,
  CONSTRAINT estados_habitacion_pkey PRIMARY KEY (empresa_id, sede_id, habitacion_id),
  -- Es un atributo vigente, sin historia (ADR-0005 §4): marcar una creada por error no impide eliminarla.
  CONSTRAINT estados_habitacion_habitacion FOREIGN KEY (empresa_id, sede_id, habitacion_id)
    REFERENCES public.habitaciones (empresa_id, sede_id, id) ON DELETE CASCADE,
  CONSTRAINT estados_habitacion_estado
    CHECK (estado IN ('sucia', 'limpia', 'inspeccionada', 'fuera-de-servicio'))
);
--> statement-breakpoint
ALTER TABLE public.estados_habitacion ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.estados_habitacion FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
-- Lectura en las sedes del contexto; cambios solo en la activa (#187, ADR-0005 §4).
DROP POLICY IF EXISTS aislamiento ON public.estados_habitacion;
--> statement-breakpoint
CREATE POLICY aislamiento ON public.estados_habitacion FOR ALL
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (empresa_id = public.app_empresa_id() AND sede_id = ANY (public.app_sedes()))
  WITH CHECK (empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id());
--> statement-breakpoint
DROP POLICY IF EXISTS cambiar_en_sede_activa ON public.estados_habitacion;
--> statement-breakpoint
CREATE POLICY cambiar_en_sede_activa ON public.estados_habitacion AS RESTRICTIVE FOR UPDATE
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (sede_id = public.app_sede_id());
--> statement-breakpoint
DROP POLICY IF EXISTS borrar_en_sede_activa ON public.estados_habitacion;
--> statement-breakpoint
CREATE POLICY borrar_en_sede_activa ON public.estados_habitacion AS RESTRICTIVE FOR DELETE
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (sede_id = public.app_sede_id());
--> statement-breakpoint
GRANT SELECT, INSERT (empresa_id, sede_id, habitacion_id, estado), UPDATE (estado)
  ON public.estados_habitacion TO gesthor_app;
--> statement-breakpoint
-- El tablero se actualiza solo: esa consulta no puede mantener viva una sesión que nadie usa en un dispositivo compartido
-- (#203). Igual a la de 0023, salvo que solo anota el uso si se le dice. La de un argumento la usa la API anterior.
GRANT gesthor_identidad TO CURRENT_USER;
--> statement-breakpoint
GRANT CREATE ON SCHEMA plataforma TO gesthor_identidad;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION plataforma.sesion_en_curso(p_sid uuid, p_cuenta_uso boolean)
  RETURNS TABLE (sede_dispositivo uuid, dispositivo text)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
BEGIN
  IF NOT plataforma.sesion_vigente(p_sid) THEN RETURN; END IF;
  IF p_cuenta_uso IS NOT FALSE THEN
    UPDATE plataforma.sesiones s SET activa_en = now()
     WHERE s.id = p_sid AND s.dispositivo_id IS NOT NULL AND s.activa_en <= now() - interval '1 minute';
  END IF;
  RETURN QUERY SELECT d.sede_id,
      CASE WHEN s.dispositivo_id IS NOT NULL THEN coalesce(d.nombre, 'Dispositivo compartido') END
    FROM plataforma.sesiones s
    LEFT JOIN plataforma.dispositivos d ON d.id = s.dispositivo_id AND d.empresa_id = s.empresa_id
   WHERE s.id = p_sid;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION plataforma.sesion_en_curso(uuid, boolean) FROM PUBLIC;
--> statement-breakpoint
ALTER FUNCTION plataforma.sesion_en_curso(uuid, boolean) OWNER TO gesthor_identidad;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION plataforma.sesion_en_curso(uuid, boolean) TO gesthor_app;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA plataforma FROM gesthor_identidad;
--> statement-breakpoint
REVOKE gesthor_identidad FROM CURRENT_USER;
