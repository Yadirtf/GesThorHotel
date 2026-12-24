-- Grupos (#93, ADR-0027): varias reservas, una por habitación, con un solo responsable.
-- La API anterior no escribe grupo_id: sus reservas quedan sueltas, que es lo que vendió.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.grupos (
  empresa_id uuid NOT NULL,
  sede_id uuid NOT NULL,
  -- Lo pone la app: repetir el envío no crea otro.
  id uuid NOT NULL,
  -- El que se dice cuando no hay nombre que mostrar. Consecutivo por sede, desde 1.
  numero integer NOT NULL,
  -- El responsable. NULL: no autorizó el uso de sus datos (ADR-0015).
  huesped_id uuid,
  PRIMARY KEY (empresa_id, sede_id, id),
  CONSTRAINT grupos_numero_unico UNIQUE (empresa_id, sede_id, numero),
  CONSTRAINT grupos_sede FOREIGN KEY (empresa_id, sede_id) REFERENCES public.sedes (empresa_id, id),
  CONSTRAINT grupos_huesped FOREIGN KEY (empresa_id, huesped_id) REFERENCES public.huespedes (empresa_id, id),
  CONSTRAINT grupos_numero CHECK (numero >= 1)
);
--> statement-breakpoint
ALTER TABLE public.grupos ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.grupos FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS aislamiento ON public.grupos;
--> statement-breakpoint
CREATE POLICY aislamiento ON public.grupos FOR ALL
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (empresa_id = public.app_empresa_id() AND sede_id = ANY (public.app_sedes()))
  WITH CHECK (empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id());
--> statement-breakpoint
-- No se cambia ni se borra: el grupo es lo que se vendió junto.
GRANT SELECT, INSERT (empresa_id, sede_id, id, numero, huesped_id) ON public.grupos TO gesthor_app;
--> statement-breakpoint
ALTER TABLE public.reservas
  -- NULL: reserva suelta.
  ADD COLUMN IF NOT EXISTS grupo_id uuid;
--> statement-breakpoint
ALTER TABLE public.reservas
  DROP CONSTRAINT IF EXISTS reservas_grupo,
  ADD CONSTRAINT reservas_grupo FOREIGN KEY (empresa_id, sede_id, grupo_id)
    REFERENCES public.grupos (empresa_id, sede_id, id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS reservas_de_grupo
  ON public.reservas (empresa_id, sede_id, grupo_id) WHERE grupo_id IS NOT NULL;
--> statement-breakpoint
GRANT INSERT (grupo_id) ON public.reservas TO gesthor_app;
