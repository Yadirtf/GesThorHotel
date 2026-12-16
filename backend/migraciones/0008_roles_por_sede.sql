-- Roles por sede (#61, ADR-0013). El dueño es miembros.es_dueno y vale en toda la empresa, también en las sedes
-- que se creen después (#63): no tiene filas aquí. Cada otra persona tiene, como mucho, un rol por sede.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.roles_sede (
  empresa_id uuid NOT NULL,
  miembro_id uuid NOT NULL,
  sede_id uuid NOT NULL,
  rol text NOT NULL
    CHECK (rol IN ('administrador', 'recepcion', 'ama-de-llaves', 'mantenimiento', 'contador')),
  asignado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (empresa_id, miembro_id, sede_id),
  FOREIGN KEY (empresa_id, miembro_id) REFERENCES public.miembros (empresa_id, id),
  FOREIGN KEY (empresa_id, sede_id) REFERENCES public.sedes (empresa_id, id)
);
--> statement-breakpoint
-- El equipo de una sede (listas y conteos por sede).
CREATE INDEX IF NOT EXISTS roles_sede_por_sede ON public.roles_sede (empresa_id, sede_id);
--> statement-breakpoint
-- Misma política única por empresa que las demás tablas de negocio (ADR-0005 §3). No filtra por app.sedes:
-- esa lista sale de esta misma tabla, y el alcance por sede lo decide el dominio (PoliticaEquipo).
ALTER TABLE public.roles_sede ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.roles_sede FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS aislamiento ON public.roles_sede;
--> statement-breakpoint
CREATE POLICY aislamiento ON public.roles_sede FOR ALL
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (empresa_id = public.app_empresa_id())
  WITH CHECK (empresa_id = public.app_empresa_id());
--> statement-breakpoint
-- Quitar un rol borra la fila: no es un dato fiscal y el cambio queda en la auditoría por eventos (#67).
GRANT SELECT, INSERT, UPDATE (rol, asignado_en), DELETE ON public.roles_sede TO gesthor_app;
--> statement-breakpoint
-- Nombrar o quitar dueños (solo otro dueño, lo exige el dominio). El cuenta_id nunca lo cambia la API.
GRANT UPDATE (es_dueno) ON public.miembros TO gesthor_app;
--> statement-breakpoint
-- Siempre queda al menos un dueño activo. El dominio lo comprueba con la empresa bloqueada; esto es la red
-- de seguridad de la base, al confirmar la transacción.
CREATE OR REPLACE FUNCTION public.exigir_dueno_activo() RETURNS trigger
  LANGUAGE plpgsql SET search_path = pg_catalog
  AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.miembros
                  WHERE empresa_id = NEW.empresa_id AND es_dueno AND estado = 'activo') THEN
    RAISE EXCEPTION 'miembros: la empresa necesita al menos un dueño activo' USING ERRCODE = 'GT002';
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.exigir_dueno_activo() FROM PUBLIC;
--> statement-breakpoint
DROP TRIGGER IF EXISTS exigir_dueno_activo ON public.miembros;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER exigir_dueno_activo AFTER UPDATE OF es_dueno, estado ON public.miembros
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.exigir_dueno_activo();
--> statement-breakpoint
-- Dar de baja cierra sus sesiones (motivo 'baja'): si solo se apagara la pertenencia, al reactivarlo dentro
-- de los 30 días un refresh viejo, quizá robado, volvería a servir.
DO $$
DECLARE
  restriccion text;
BEGIN
  SELECT conname INTO restriccion FROM pg_constraint
   WHERE conrelid = 'plataforma.sesiones'::regclass AND contype = 'c'
     AND pg_get_constraintdef(oid) LIKE '%motivo_revocacion%' AND pg_get_constraintdef(oid) LIKE '%cierre%';
  IF restriccion IS NOT NULL THEN
    EXECUTE format('ALTER TABLE plataforma.sesiones DROP CONSTRAINT %I', restriccion);
  END IF;
END
$$;
--> statement-breakpoint
ALTER TABLE plataforma.sesiones ADD CONSTRAINT sesiones_motivo_valido
  CHECK (motivo_revocacion IN ('cierre', 'reuso', 'todas', 'baja'));
--> statement-breakpoint
-- La función es de gesthor_identidad: quien migra la reemplaza siendo miembro de ese rol un momento.
GRANT gesthor_identidad TO CURRENT_USER;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION plataforma.sincronizar_pertenencia() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
BEGIN
  UPDATE plataforma.pertenencias SET activa = (NEW.estado = 'activo')
   WHERE cuenta_id = NEW.cuenta_id AND empresa_id = NEW.empresa_id;
  IF NEW.estado <> 'activo' THEN
    UPDATE plataforma.sesiones SET revocada_en = now(), motivo_revocacion = 'baja'
     WHERE cuenta_id = NEW.cuenta_id AND empresa_id = NEW.empresa_id AND revocada_en IS NULL;
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
-- Nombre y correo de las cuentas del equipo de la empresa del contexto, activas o dadas de baja, para la lista
-- del equipo (#61). gesthor_app no lee plataforma.cuentas: solo esto, y solo de su empresa.
CREATE OR REPLACE FUNCTION plataforma.equipo_de_empresa()
  RETURNS TABLE (cuenta_id uuid, nombre text, correo text)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
  AS $$
  SELECT c.id, c.nombre, c.correo FROM plataforma.pertenencias pe
    JOIN plataforma.cuentas c ON c.id = pe.cuenta_id
   WHERE pe.empresa_id = nullif(current_setting('app.empresa_id', true), '')::uuid;
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION plataforma.equipo_de_empresa() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION plataforma.equipo_de_empresa() TO gesthor_app;
--> statement-breakpoint
GRANT CREATE ON SCHEMA plataforma TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.equipo_de_empresa() OWNER TO gesthor_identidad;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA plataforma FROM gesthor_identidad;
--> statement-breakpoint
REVOKE gesthor_identidad FROM CURRENT_USER;
