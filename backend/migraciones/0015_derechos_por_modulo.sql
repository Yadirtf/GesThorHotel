-- Derechos por módulo y sede (#64, ADR-0011): bitácora solo de inserción. El estado (activo, solo lectura o sin
-- contratar) se calcula al leerla, en orden de id; nada se edita ni se borra, así que la bitácora es la auditoría.
--   origen: por qué se otorgó. Cada origen se cuenta aparte: apagar una prueba no toca lo pagado.
--   vence_en: NULL es sin vencimiento, solo posible al otorgar por suscripción.
--   actor_id: quien actúa según el contexto de la transacción (un operador, o el sistema con el uuid cero). No
--     tiene llave foránea porque no siempre es una cuenta del hotel. La aplicación no puede escribirlo aparte.
--   id: consecutivo interno que da el orden; nunca sale por la API (ADR-0005 §3).
-- 'prorrogar' lo agrega #74.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.movimientos_derecho (
  empresa_id uuid NOT NULL,
  id bigint GENERATED ALWAYS AS IDENTITY,
  sede_id uuid NOT NULL,
  modulo text NOT NULL CHECK (modulo ~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*$' AND length(modulo) <= 50),
  tipo text NOT NULL CHECK (tipo IN ('otorgar', 'revocar')),
  origen text NOT NULL CHECK (origen IN ('suscripcion', 'prueba', 'regalo')),
  desde timestamptz NOT NULL,
  vence_en timestamptz,
  motivo text CHECK (length(btrim(motivo)) BETWEEN 1 AND 500),
  pago_ref text CHECK (length(btrim(pago_ref)) BETWEEN 1 AND 100),
  actor_id uuid NOT NULL DEFAULT nullif(current_setting('app.usuario_id', true), '')::uuid,
  creado_en timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (empresa_id, id),
  FOREIGN KEY (empresa_id, sede_id) REFERENCES public.sedes (empresa_id, id),
  CONSTRAINT movimientos_derecho_vigencia CHECK (vence_en > desde),
  -- Solo un pago otorga una suscripción, y ningún otro movimiento lleva pago.
  CONSTRAINT movimientos_derecho_pago
    CHECK ((tipo = 'otorgar' AND origen = 'suscripcion') = (pago_ref IS NOT NULL)),
  -- Las pruebas y los regalos siempre vencen; un corte no vence.
  CONSTRAINT movimientos_derecho_vencimiento
    CHECK (CASE WHEN tipo = 'revocar' THEN vence_en IS NULL
                ELSE origen = 'suscripcion' OR vence_en IS NOT NULL END),
  CONSTRAINT movimientos_derecho_motivo CHECK (pago_ref IS NOT NULL OR motivo IS NOT NULL)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS movimientos_derecho_por_modulo
  ON public.movimientos_derecho (empresa_id, sede_id, modulo, id);
--> statement-breakpoint
-- Un pago cubre varios módulos y sedes, pero otorga cada uno una sola vez.
CREATE UNIQUE INDEX IF NOT EXISTS movimientos_derecho_pago_unico
  ON public.movimientos_derecho (empresa_id, pago_ref, sede_id, modulo) WHERE pago_ref IS NOT NULL;
--> statement-breakpoint
ALTER TABLE public.movimientos_derecho ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.movimientos_derecho FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS aislamiento ON public.movimientos_derecho;
--> statement-breakpoint
CREATE POLICY aislamiento ON public.movimientos_derecho FOR ALL
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (empresa_id = public.app_empresa_id() AND sede_id = ANY (public.app_sedes()))
  WITH CHECK (empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id());
--> statement-breakpoint
-- Sin UPDATE ni DELETE (excepción de ADR-0011 a ADR-0005 §1). id, actor_id y creado_en los pone la base.
GRANT SELECT ON public.movimientos_derecho TO gesthor_app;
--> statement-breakpoint
GRANT INSERT (empresa_id, sede_id, modulo, tipo, origen, desde, vence_en, motivo, pago_ref)
  ON public.movimientos_derecho TO gesthor_app;
