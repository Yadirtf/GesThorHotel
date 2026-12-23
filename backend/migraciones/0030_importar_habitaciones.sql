-- Carga de habitaciones desde Excel (#78, ADR-0019). La API guarda aquí las filas ya validadas y publica un evento
-- con el id: la outbox no tiene RLS y su carga no pasa de 16 KB. Un manejador de la cola crea las habitaciones.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.importaciones_habitaciones (
  empresa_id uuid NOT NULL,
  sede_id uuid NOT NULL,
  -- Lo pone la app: repetir la petición no crea otra.
  id uuid NOT NULL,
  estado text NOT NULL DEFAULT 'pendiente',
  cuantas smallint NOT NULL,
  -- Cuántas se crearon; las demás ya existían.
  creadas smallint,
  -- SHA-256 de las filas como llegaron: distingue un reintento de otro archivo con el mismo id.
  huella text NOT NULL,
  -- [{numero, tipo, piso}], solo mientras espera: al terminar se vacía.
  filas jsonb,
  -- [{fila, campo, codigo, valor}]: por qué no se hizo.
  fallos jsonb,
  creada_en timestamptz NOT NULL,
  CONSTRAINT importaciones_habitaciones_pkey PRIMARY KEY (empresa_id, id),
  CONSTRAINT importaciones_habitaciones_sede FOREIGN KEY (empresa_id, sede_id)
    REFERENCES public.sedes (empresa_id, id),
  CONSTRAINT importaciones_habitaciones_estado CHECK (estado IN ('pendiente', 'lista', 'fallida')),
  CONSTRAINT importaciones_habitaciones_cuantas CHECK (cuantas BETWEEN 1 AND 500),
  CONSTRAINT importaciones_habitaciones_creadas CHECK (creadas BETWEEN 0 AND cuantas),
  CONSTRAINT importaciones_habitaciones_huella CHECK (huella ~ '^[0-9a-f]{64}$'),
  CONSTRAINT importaciones_habitaciones_segun_estado CHECK (
    (filas IS NOT NULL) = (estado = 'pendiente')
    AND (creadas IS NOT NULL) = (estado = 'lista')
    AND (fallos IS NOT NULL) = (estado = 'fallida')),
  CONSTRAINT importaciones_habitaciones_filas CHECK (filas IS NULL OR CASE
    WHEN jsonb_typeof(filas) = 'array'
    THEN jsonb_array_length(filas) = cuantas AND pg_column_size(filas) <= 262144 ELSE false END),
  CONSTRAINT importaciones_habitaciones_fallos CHECK (fallos IS NULL OR CASE
    WHEN jsonb_typeof(fallos) = 'array'
    THEN jsonb_array_length(fallos) BETWEEN 1 AND 1500 AND pg_column_size(fallos) <= 524288 ELSE false END)
);
--> statement-breakpoint
-- Una a la vez por sede: también acota cuánto guarda quien repite archivos.
CREATE UNIQUE INDEX IF NOT EXISTS importaciones_habitaciones_una_pendiente
  ON public.importaciones_habitaciones (empresa_id, sede_id) WHERE estado = 'pendiente';
--> statement-breakpoint
-- La última de la sede y el retiro de las viejas.
CREATE INDEX IF NOT EXISTS importaciones_habitaciones_por_fecha
  ON public.importaciones_habitaciones (empresa_id, sede_id, creada_en);
--> statement-breakpoint
ALTER TABLE public.importaciones_habitaciones ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.importaciones_habitaciones FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
-- Lectura en las sedes del contexto; cambios y borrados solo en la activa (#187, ADR-0005 §4).
DROP POLICY IF EXISTS aislamiento ON public.importaciones_habitaciones;
--> statement-breakpoint
CREATE POLICY aislamiento ON public.importaciones_habitaciones FOR ALL
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (empresa_id = public.app_empresa_id() AND sede_id = ANY (public.app_sedes()))
  WITH CHECK (empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id());
--> statement-breakpoint
DROP POLICY IF EXISTS cambiar_en_sede_activa ON public.importaciones_habitaciones;
--> statement-breakpoint
CREATE POLICY cambiar_en_sede_activa ON public.importaciones_habitaciones AS RESTRICTIVE FOR UPDATE
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (sede_id = public.app_sede_id());
--> statement-breakpoint
-- Se suma a la anterior: una terminada ya no cambia. Sin el WITH CHECK valdría el USING y ninguna podría terminar.
CREATE POLICY terminada_no_cambia ON public.importaciones_habitaciones AS RESTRICTIVE FOR UPDATE
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (estado = 'pendiente') WITH CHECK (true);
--> statement-breakpoint
DROP POLICY IF EXISTS borrar_en_sede_activa ON public.importaciones_habitaciones;
--> statement-breakpoint
CREATE POLICY borrar_en_sede_activa ON public.importaciones_habitaciones AS RESTRICTIVE FOR DELETE
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (sede_id = public.app_sede_id());
--> statement-breakpoint
-- El estado inicial lo pone la base. El despachador no toca esta tabla: el manejador escribe con gesthor_app.
GRANT SELECT, INSERT (empresa_id, sede_id, id, cuantas, huella, filas, creada_en),
  UPDATE (estado, creadas, filas, fallos), DELETE ON public.importaciones_habitaciones TO gesthor_app;
