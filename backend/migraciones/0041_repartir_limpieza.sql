-- Repartir la limpieza (#89, ADR-0025): quién limpia cada habitación hoy, y el rol de quien solo ve las suyas.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE public.roles_sede
  DROP CONSTRAINT IF EXISTS roles_sede_rol_check,
  ADD CONSTRAINT roles_sede_rol_check CHECK (rol IN
    ('administrador', 'recepcion', 'ama-de-llaves', 'camarera', 'mantenimiento', 'contador'));
--> statement-breakpoint
-- Cuándo cambió el estado por última vez. La pone la base: así también la lleva la API anterior. NULL: antes de esto.
ALTER TABLE public.estados_habitacion ADD COLUMN IF NOT EXISTS marcada_en timestamptz;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.anotar_cuando_se_marco() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
BEGIN
  NEW.marcada_en := now();
  RETURN NEW;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.anotar_cuando_se_marco() FROM PUBLIC;
--> statement-breakpoint
DROP TRIGGER IF EXISTS anotar_cuando_se_marco ON public.estados_habitacion;
--> statement-breakpoint
CREATE TRIGGER anotar_cuando_se_marco BEFORE INSERT OR UPDATE ON public.estados_habitacion
  FOR EACH ROW EXECUTE FUNCTION public.anotar_cuando_se_marco();
--> statement-breakpoint
-- Una fila por habitación y día. Si está hecha lo dice el estado de la habitación.
CREATE TABLE IF NOT EXISTS public.asignaciones_limpieza (
  empresa_id uuid NOT NULL,
  sede_id uuid NOT NULL,
  fecha date NOT NULL,
  habitacion_id uuid NOT NULL,
  -- NULL: se la quitaron. La fila queda: dice que la habitación ya entró en el reparto de ese día.
  miembro_id uuid,
  CONSTRAINT asignaciones_limpieza_pkey PRIMARY KEY (empresa_id, sede_id, fecha, habitacion_id),
  -- No impide eliminar una habitación creada por error: lo que pasó queda en la auditoría (ADR-0025).
  CONSTRAINT asignaciones_limpieza_habitacion FOREIGN KEY (empresa_id, sede_id, habitacion_id)
    REFERENCES public.habitaciones (empresa_id, sede_id, id) ON DELETE CASCADE,
  CONSTRAINT asignaciones_limpieza_miembro FOREIGN KEY (empresa_id, miembro_id)
    REFERENCES public.miembros (empresa_id, id)
);
--> statement-breakpoint
ALTER TABLE public.asignaciones_limpieza ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.asignaciones_limpieza FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
-- Lectura en las sedes del contexto; cambios solo en la activa (#187, ADR-0005 §4).
DROP POLICY IF EXISTS aislamiento ON public.asignaciones_limpieza;
--> statement-breakpoint
CREATE POLICY aislamiento ON public.asignaciones_limpieza FOR ALL
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (empresa_id = public.app_empresa_id() AND sede_id = ANY (public.app_sedes()))
  WITH CHECK (empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id());
--> statement-breakpoint
DROP POLICY IF EXISTS cambiar_en_sede_activa ON public.asignaciones_limpieza;
--> statement-breakpoint
CREATE POLICY cambiar_en_sede_activa ON public.asignaciones_limpieza AS RESTRICTIVE FOR UPDATE
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (sede_id = public.app_sede_id());
--> statement-breakpoint
DROP POLICY IF EXISTS borrar_en_sede_activa ON public.asignaciones_limpieza;
--> statement-breakpoint
CREATE POLICY borrar_en_sede_activa ON public.asignaciones_limpieza AS RESTRICTIVE FOR DELETE
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (sede_id = public.app_sede_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE (miembro_id) ON public.asignaciones_limpieza TO gesthor_app;
