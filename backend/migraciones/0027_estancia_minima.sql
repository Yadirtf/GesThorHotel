-- Estancia mínima de una temporada (#79): cuántas noches reserva, como poco, quien entra en ella. NULL: sin mínimo.
-- Las temporadas que ya existen quedan sin mínimo y lo ya reservado no cambia.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE public.temporadas ADD COLUMN IF NOT EXISTS estancia_minima smallint
  CONSTRAINT temporadas_estancia_minima CHECK (estancia_minima BETWEEN 2 AND 30);
--> statement-breakpoint
GRANT INSERT (estancia_minima), UPDATE (estancia_minima) ON public.temporadas TO gesthor_app;
