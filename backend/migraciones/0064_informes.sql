-- Informes (#110, ADR-0043). Los de ocupación no necesitan índices nuevos: entran por las estadías de esos días.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
-- Quién lo anotó. En lo de antes queda vacío: no se sabe. Sin GRANT: la API no lo puede escribir, sale de la sesión.
ALTER TABLE public.movimientos_folio ADD COLUMN IF NOT EXISTS registrado_por uuid;
--> statement-breakpoint
ALTER TABLE public.movimientos_folio
  ALTER COLUMN registrado_por SET DEFAULT nullif(current_setting('app.usuario_id', true), '')::uuid;
--> statement-breakpoint
ALTER TABLE public.movimientos_folio DROP CONSTRAINT IF EXISTS movimientos_folio_registrado_por;
--> statement-breakpoint
ALTER TABLE public.movimientos_folio ADD CONSTRAINT movimientos_folio_registrado_por
  FOREIGN KEY (empresa_id, registrado_por) REFERENCES public.miembros (empresa_id, cuenta_id);
