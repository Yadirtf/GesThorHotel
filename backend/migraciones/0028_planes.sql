-- Planes de precio (#79, ADR-0017): otra forma de cobrar la misma noche, con suplemento por persona, descuento o los dos.
-- La API anterior no escribe plan_id: sus reservas quedan con la tarifa normal, que es lo que vendió.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
-- Las dos de una vez y en el orden en que las toma la API, que lee reservas y luego estadias: al revés se bloquearían.
LOCK TABLE public.reservas, public.estadias IN ACCESS EXCLUSIVE MODE;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.planes (
  empresa_id uuid NOT NULL,
  sede_id uuid NOT NULL,
  id uuid NOT NULL,
  nombre text NOT NULL,
  -- Por persona y noche, con impuestos. NULL: no suma.
  suplemento numeric(18,2),
  -- Puntos de porcentaje sobre la noche, antes del suplemento. NULL: no descuenta.
  descuento smallint,
  no_reembolsable boolean NOT NULL,
  -- No se borra: lo citan las reservas que lo tienen.
  archivado boolean NOT NULL DEFAULT false,
  PRIMARY KEY (empresa_id, id),
  CONSTRAINT planes_de_sede UNIQUE (empresa_id, sede_id, id),
  CONSTRAINT planes_sede FOREIGN KEY (empresa_id, sede_id) REFERENCES public.sedes (empresa_id, id),
  CONSTRAINT planes_nombre CHECK (char_length(nombre) BETWEEN 2 AND 40),
  CONSTRAINT planes_suplemento CHECK (suplemento BETWEEN 1000 AND 1000000 AND suplemento = trunc(suplemento)),
  CONSTRAINT planes_descuento CHECK (descuento BETWEEN 1 AND 50),
  CONSTRAINT planes_cambia_algo CHECK (suplemento IS NOT NULL OR descuento IS NOT NULL)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS planes_nombre_unico
  ON public.planes (empresa_id, sede_id, lower(nombre)) WHERE NOT archivado;
--> statement-breakpoint
ALTER TABLE public.planes ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.planes FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS aislamiento ON public.planes;
--> statement-breakpoint
CREATE POLICY aislamiento ON public.planes FOR ALL
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (empresa_id = public.app_empresa_id() AND sede_id = ANY (public.app_sedes()))
  WITH CHECK (empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id());
--> statement-breakpoint
DROP POLICY IF EXISTS cambiar_en_sede_activa ON public.planes;
--> statement-breakpoint
CREATE POLICY cambiar_en_sede_activa ON public.planes AS RESTRICTIVE FOR UPDATE
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (sede_id = public.app_sede_id());
--> statement-breakpoint
DROP POLICY IF EXISTS archivar_una_vez ON public.planes;
--> statement-breakpoint
-- Uno archivado no vuelve ni cambia. WITH CHECK (true): sin él se exigiría lo mismo a la fila que se archiva.
CREATE POLICY archivar_una_vez ON public.planes AS RESTRICTIVE FOR UPDATE
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (NOT archivado) WITH CHECK (true);
--> statement-breakpoint
-- El nombre y si es reembolsable no se cambian: son lo que se le prometió a quien ya reservó.
GRANT SELECT, INSERT (empresa_id, sede_id, id, nombre, suplemento, descuento, no_reembolsable),
  UPDATE (suplemento, descuento, archivado) ON public.planes TO gesthor_app;
--> statement-breakpoint
ALTER TABLE public.reservas
  -- NULL: tarifa normal.
  ADD COLUMN IF NOT EXISTS plan_id uuid,
  -- El día en que se vendió con un plan no reembolsable: desde ahí se cuentan los días para arrepentirse.
  ADD COLUMN IF NOT EXISTS no_reembolsable_desde date;
--> statement-breakpoint
ALTER TABLE public.reservas
  DROP CONSTRAINT IF EXISTS reservas_plan,
  DROP CONSTRAINT IF EXISTS reservas_no_reembolsable_con_plan,
  ADD CONSTRAINT reservas_plan FOREIGN KEY (empresa_id, sede_id, plan_id)
    REFERENCES public.planes (empresa_id, sede_id, id),
  ADD CONSTRAINT reservas_no_reembolsable_con_plan
    CHECK (no_reembolsable_desde IS NULL OR plan_id IS NOT NULL);
--> statement-breakpoint
GRANT INSERT (plan_id, no_reembolsable_desde) ON public.reservas TO gesthor_app;
--> statement-breakpoint
-- Los topes de 0025 y 0026 más el suplemento de 20 personas: 20 millones por noche.
ALTER TABLE public.noches_reserva
  DROP CONSTRAINT IF EXISTS noches_reserva_precio,
  ADD CONSTRAINT noches_reserva_precio CHECK (precio BETWEEN 1000 AND 2020000000 AND precio = trunc(precio));
--> statement-breakpoint
ALTER TABLE public.cancelaciones
  DROP CONSTRAINT IF EXISTS cancelaciones_penalidad,
  ADD CONSTRAINT cancelaciones_penalidad CHECK (penalidad BETWEEN 0 AND 147864000000
    AND penalidad = trunc(penalidad) AND (motivo <> 'hotel' OR penalidad = 0));
