-- La empresa o agencia que responde por un grupo (#246, ADR-0027). La API anterior no la escribe ni la lee.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE public.grupos ADD COLUMN IF NOT EXISTS compania_id uuid;
--> statement-breakpoint
ALTER TABLE public.grupos
  DROP CONSTRAINT IF EXISTS grupos_compania,
  DROP CONSTRAINT IF EXISTS grupos_un_responsable,
  ADD CONSTRAINT grupos_compania FOREIGN KEY (empresa_id, compania_id)
    REFERENCES public.companias (empresa_id, id),
  ADD CONSTRAINT grupos_un_responsable CHECK (num_nonnulls(huesped_id, compania_id) <= 1);
--> statement-breakpoint
-- A quién se le cobra una reserva de grupo lo dice el grupo: nunca hay dos respuestas (#101).
ALTER TABLE public.reservas
  DROP CONSTRAINT IF EXISTS reservas_compania_o_grupo,
  ADD CONSTRAINT reservas_compania_o_grupo CHECK (grupo_id IS NULL OR compania_id IS NULL);
--> statement-breakpoint
-- Se pone al crearlo y no cambia.
GRANT INSERT (compania_id) ON public.grupos TO gesthor_app;
