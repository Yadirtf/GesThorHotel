-- La empresa o agencia por la que viene el huésped (#92, ADR-0026). Es la de hoy: el cobro (#101) guardará la suya.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE public.huespedes ADD COLUMN IF NOT EXISTS compania_id uuid;
--> statement-breakpoint
ALTER TABLE public.huespedes DROP CONSTRAINT IF EXISTS huespedes_compania;
--> statement-breakpoint
ALTER TABLE public.huespedes ADD CONSTRAINT huespedes_compania
  FOREIGN KEY (empresa_id, compania_id) REFERENCES public.companias (empresa_id, id);
--> statement-breakpoint
-- Solo se pone en una ficha que ya existe: al crearla nadie la escribe.
GRANT UPDATE (compania_id) ON public.huespedes TO gesthor_app;
