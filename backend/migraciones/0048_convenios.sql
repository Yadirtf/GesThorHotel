-- Tarifa de convenio (#92, ADR-0026): un plan que solo se ofrece a las empresas que lo tienen, una por sede.
-- La API anterior no conoce `convenio`: ofrecería a todos un plan de convenio. Antes de volver a ella hay que archivarlos.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
-- Se decide al crearlo y no cambia: volverlo público mostraría a todos lo que se acordó con una empresa.
ALTER TABLE public.planes ADD COLUMN IF NOT EXISTS convenio boolean NOT NULL DEFAULT false;
--> statement-breakpoint
GRANT INSERT (convenio) ON public.planes TO gesthor_app;
--> statement-breakpoint
-- Para que la base misma impida ponerle a una empresa un plan que es para todos.
CREATE UNIQUE INDEX IF NOT EXISTS planes_por_clase ON public.planes (empresa_id, sede_id, id, convenio);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.convenios (
  empresa_id uuid NOT NULL,
  sede_id uuid NOT NULL,
  compania_id uuid NOT NULL,
  plan_id uuid NOT NULL,
  de_convenio boolean NOT NULL GENERATED ALWAYS AS (true) STORED,
  PRIMARY KEY (empresa_id, sede_id, compania_id),
  CONSTRAINT convenios_sede FOREIGN KEY (empresa_id, sede_id) REFERENCES public.sedes (empresa_id, id),
  CONSTRAINT convenios_compania FOREIGN KEY (empresa_id, compania_id) REFERENCES public.companias (empresa_id, id),
  CONSTRAINT convenios_plan FOREIGN KEY (empresa_id, sede_id, plan_id, de_convenio)
    REFERENCES public.planes (empresa_id, sede_id, id, convenio)
);
--> statement-breakpoint
-- Al archivar un plan se quita de las empresas que lo tenían.
CREATE INDEX IF NOT EXISTS convenios_por_plan ON public.convenios (empresa_id, sede_id, plan_id);
--> statement-breakpoint
ALTER TABLE public.convenios ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.convenios FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS aislamiento ON public.convenios;
--> statement-breakpoint
CREATE POLICY aislamiento ON public.convenios FOR ALL
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (empresa_id = public.app_empresa_id() AND sede_id = ANY (public.app_sedes()))
  WITH CHECK (empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id());
--> statement-breakpoint
DROP POLICY IF EXISTS cambiar_en_sede_activa ON public.convenios;
--> statement-breakpoint
CREATE POLICY cambiar_en_sede_activa ON public.convenios AS RESTRICTIVE FOR UPDATE
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (sede_id = public.app_sede_id());
--> statement-breakpoint
DROP POLICY IF EXISTS borrar_en_sede_activa ON public.convenios;
--> statement-breakpoint
CREATE POLICY borrar_en_sede_activa ON public.convenios AS RESTRICTIVE FOR DELETE
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (sede_id = public.app_sede_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE (plan_id), DELETE ON public.convenios TO gesthor_app;
