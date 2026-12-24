-- Por cuál empresa o agencia viene la reserva (#92, ADR-0026). La API anterior no la escribe: sus reservas quedan sin empresa.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE public.reservas ADD COLUMN IF NOT EXISTS compania_id uuid;
--> statement-breakpoint
ALTER TABLE public.reservas DROP CONSTRAINT IF EXISTS reservas_compania;
--> statement-breakpoint
ALTER TABLE public.reservas ADD CONSTRAINT reservas_compania
  FOREIGN KEY (empresa_id, compania_id) REFERENCES public.companias (empresa_id, id);
--> statement-breakpoint
-- Se pone al vender y no cambia: de ella dependerá a quién se le cobra (#101).
GRANT INSERT (compania_id) ON public.reservas TO gesthor_app;
