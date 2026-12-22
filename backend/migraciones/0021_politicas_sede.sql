-- Políticas de la sede (#70): horarios, cancelación, niños y mascotas. Cada cambio es una fila nueva y ninguna se
-- edita ni se borra: la reserva (#80) guardará el número con el que se creó y sus condiciones no cambian.
-- Sin filas valen las del dominio (POLITICA_POR_DEFECTO). Quién y cuándo las cambió queda en la outbox.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.politicas_sede (
  empresa_id uuid NOT NULL,
  sede_id uuid NOT NULL,
  numero integer NOT NULL CHECK (numero >= 1),
  hora_entrada time(0) NOT NULL,
  hora_salida time(0) NOT NULL,
  -- Días antes de la entrada, a la hora de entrada. NULL: cancelar nunca cuesta.
  dias_cancelacion_gratis smallint,
  recibe_ninos boolean NOT NULL,
  recibe_mascotas boolean NOT NULL,
  PRIMARY KEY (empresa_id, sede_id, numero),
  CONSTRAINT politicas_sede_de_sede FOREIGN KEY (empresa_id, sede_id)
    REFERENCES public.sedes (empresa_id, id),
  -- Horas en punto; PostgreSQL acepta '24:00' como time.
  CONSTRAINT politicas_sede_horas CHECK (hora_salida <= hora_entrada AND hora_entrada < TIME '24:00'
    AND date_trunc('hour', hora_entrada) = hora_entrada::interval
    AND date_trunc('hour', hora_salida) = hora_salida::interval),
  CONSTRAINT politicas_sede_cancelacion CHECK (dias_cancelacion_gratis IN (0, 1, 3, 7))
);
--> statement-breakpoint
ALTER TABLE public.politicas_sede ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.politicas_sede FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS aislamiento ON public.politicas_sede;
--> statement-breakpoint
CREATE POLICY aislamiento ON public.politicas_sede FOR ALL
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (empresa_id = public.app_empresa_id() AND sede_id = ANY (public.app_sedes()))
  WITH CHECK (empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id());
--> statement-breakpoint
GRANT SELECT, INSERT ON public.politicas_sede TO gesthor_app;
