-- Pisos, tipos de habitación y habitaciones de la sede (#65). Una habitación inactiva sale del inventario (no se
-- vende ni se cobra); sucia, limpia o fuera de servicio son de #81 y no van aquí. El precio es de #71.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.pisos (
  empresa_id uuid NOT NULL,
  sede_id uuid NOT NULL,
  id uuid NOT NULL,
  nombre text NOT NULL CHECK (nombre = btrim(nombre) AND length(nombre) BETWEEN 1 AND 40),
  PRIMARY KEY (empresa_id, id),
  CONSTRAINT pisos_de_sede UNIQUE (empresa_id, sede_id, id),
  FOREIGN KEY (empresa_id, sede_id) REFERENCES public.sedes (empresa_id, id)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS pisos_nombre_unico ON public.pisos (empresa_id, sede_id, lower(nombre));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.tipos_habitacion (
  empresa_id uuid NOT NULL,
  sede_id uuid NOT NULL,
  id uuid NOT NULL,
  nombre text NOT NULL CHECK (nombre = btrim(nombre) AND length(nombre) BETWEEN 2 AND 60),
  capacidad smallint NOT NULL CHECK (capacidad BETWEEN 1 AND 20),
  -- Cuántas camas de cada clase: {"doble": 1, "sencilla": 2}. Una clase no se puede repetir.
  camas jsonb NOT NULL,
  amenidades text[] NOT NULL,
  PRIMARY KEY (empresa_id, id),
  CONSTRAINT tipos_habitacion_de_sede UNIQUE (empresa_id, sede_id, id),
  FOREIGN KEY (empresa_id, sede_id) REFERENCES public.sedes (empresa_id, id),
  CONSTRAINT tipos_habitacion_camas CHECK (CASE WHEN jsonb_typeof(camas) = 'object' THEN
    camas <> '{}'
    AND camas - ARRAY['sencilla', 'semidoble', 'doble', 'queen', 'king', 'camarote', 'sofa-cama'] = '{}'
    AND NOT jsonb_path_exists(camas, 'strict $.* ? (@.type() != "number")')
    AND NOT jsonb_path_exists(camas, '$.* ? (@ < 1 || @ > 10 || @.floor() != @)', '{}', true)
    ELSE false END),
  -- Con CASE: solo suma cuando ya se sabe que todo es número.
  CONSTRAINT tipos_habitacion_total_camas CHECK (CASE
    WHEN jsonb_typeof(camas) = 'object' AND NOT jsonb_path_exists(camas, 'strict $.* ? (@.type() != "number")')
    THEN coalesce((camas ->> 'sencilla')::numeric, 0) + coalesce((camas ->> 'semidoble')::numeric, 0)
       + coalesce((camas ->> 'doble')::numeric, 0) + coalesce((camas ->> 'queen')::numeric, 0)
       + coalesce((camas ->> 'king')::numeric, 0) + coalesce((camas ->> 'camarote')::numeric, 0)
       + coalesce((camas ->> 'sofa-cama')::numeric, 0) <= 20
    ELSE false END),
  CONSTRAINT tipos_habitacion_amenidades CHECK (cardinality(amenidades) <= 12 AND amenidades <@ ARRAY[
    'aire-acondicionado', 'ventilador', 'agua-caliente', 'bano-privado', 'televisor', 'nevera', 'cocineta',
    'caja-fuerte', 'balcon', 'vista', 'jacuzzi', 'accesible'])
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS tipos_habitacion_nombre_unico
  ON public.tipos_habitacion (empresa_id, sede_id, lower(nombre));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.habitaciones (
  empresa_id uuid NOT NULL,
  sede_id uuid NOT NULL,
  id uuid NOT NULL,
  -- Ya normalizado por el dominio (mayúsculas, un espacio): por eso el único no necesita lower().
  numero text NOT NULL CHECK (length(numero) <= 20 AND numero ~ '^[A-Z0-9ÁÉÍÓÚÜÑ]+([ -][A-Z0-9ÁÉÍÓÚÜÑ]+)*$'),
  tipo_id uuid NOT NULL,
  -- NULL: el hotel no trabaja por pisos (cabañas, casas).
  piso_id uuid,
  estado text NOT NULL DEFAULT 'activa' CHECK (estado IN ('activa', 'inactiva')),
  PRIMARY KEY (empresa_id, id),
  CONSTRAINT habitaciones_de_sede UNIQUE (empresa_id, sede_id, id),
  CONSTRAINT habitaciones_numero_unico UNIQUE (empresa_id, sede_id, numero),
  FOREIGN KEY (empresa_id, sede_id) REFERENCES public.sedes (empresa_id, id),
  CONSTRAINT habitaciones_tipo FOREIGN KEY (empresa_id, sede_id, tipo_id)
    REFERENCES public.tipos_habitacion (empresa_id, sede_id, id),
  CONSTRAINT habitaciones_piso FOREIGN KEY (empresa_id, sede_id, piso_id)
    REFERENCES public.pisos (empresa_id, sede_id, id)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS habitaciones_por_tipo ON public.habitaciones (empresa_id, sede_id, tipo_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS habitaciones_por_piso ON public.habitaciones (empresa_id, sede_id, piso_id);
--> statement-breakpoint
-- Lectura en las sedes del contexto; cambios y borrados solo en la activa (#187, ADR-0005 §4).
DO $$
DECLARE
  tabla text;
BEGIN
  FOREACH tabla IN ARRAY ARRAY['pisos', 'tipos_habitacion', 'habitaciones'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tabla);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', tabla);
    EXECUTE format('DROP POLICY IF EXISTS aislamiento ON public.%I', tabla);
    EXECUTE format('CREATE POLICY aislamiento ON public.%I FOR ALL
      TO gesthor_app, gesthor_worker, gesthor_lectura
      USING (empresa_id = public.app_empresa_id() AND sede_id = ANY (public.app_sedes()))
      WITH CHECK (empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id())', tabla);
    EXECUTE format('DROP POLICY IF EXISTS cambiar_en_sede_activa ON public.%I', tabla);
    EXECUTE format('CREATE POLICY cambiar_en_sede_activa ON public.%I AS RESTRICTIVE FOR UPDATE
      TO gesthor_app, gesthor_worker, gesthor_lectura
      USING (sede_id = public.app_sede_id())', tabla);
    EXECUTE format('DROP POLICY IF EXISTS borrar_en_sede_activa ON public.%I', tabla);
    EXECUTE format('CREATE POLICY borrar_en_sede_activa ON public.%I AS RESTRICTIVE FOR DELETE
      TO gesthor_app, gesthor_worker, gesthor_lectura
      USING (sede_id = public.app_sede_id())', tabla);
  END LOOP;
END
$$;
--> statement-breakpoint
-- La llave y la sede no se cambian nunca; el estado inicial lo pone la base (sin INSERT de estado).
GRANT SELECT, INSERT (empresa_id, sede_id, id, nombre), UPDATE (nombre), DELETE
  ON public.pisos TO gesthor_app;
--> statement-breakpoint
GRANT SELECT, INSERT (empresa_id, sede_id, id, nombre, capacidad, camas, amenidades),
  UPDATE (nombre, capacidad, camas, amenidades), DELETE ON public.tipos_habitacion TO gesthor_app;
--> statement-breakpoint
GRANT SELECT, INSERT (empresa_id, sede_id, id, numero, tipo_id, piso_id),
  UPDATE (numero, tipo_id, piso_id, estado), DELETE ON public.habitaciones TO gesthor_app;
