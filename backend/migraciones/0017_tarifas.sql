-- Precio por noche de cada tipo de habitación y temporadas de la sede (#71). Es el precio final que paga el huésped,
-- con impuestos: separarlos o eximirlos es de facturación. Una reserva copia sus precios (#80).
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
-- Sin fila, el tipo no tiene precio y no se puede cotizar: nunca vale 0.
CREATE TABLE IF NOT EXISTS public.tarifas_base (
  empresa_id uuid NOT NULL,
  sede_id uuid NOT NULL,
  tipo_id uuid NOT NULL,
  precio numeric(18,2) NOT NULL,
  PRIMARY KEY (empresa_id, sede_id, tipo_id),
  CONSTRAINT tarifas_base_precio CHECK (precio BETWEEN 1000 AND 100000000 AND precio = trunc(precio)),
  -- El precio es un atributo del tipo: se va con él. Lo ya reservado no depende de esta fila.
  CONSTRAINT tarifas_base_tipo FOREIGN KEY (empresa_id, sede_id, tipo_id)
    REFERENCES public.tipos_habitacion (empresa_id, sede_id, id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.temporadas (
  empresa_id uuid NOT NULL,
  sede_id uuid NOT NULL,
  id uuid NOT NULL,
  nombre text NOT NULL CHECK (nombre = btrim(nombre) AND length(nombre) BETWEEN 2 AND 60),
  -- Primera y última noche, ambas incluidas.
  desde date NOT NULL,
  hasta date NOT NULL,
  PRIMARY KEY (empresa_id, id),
  CONSTRAINT temporadas_de_sede UNIQUE (empresa_id, sede_id, id),
  FOREIGN KEY (empresa_id, sede_id) REFERENCES public.sedes (empresa_id, id),
  -- Acotadas también contra 'infinity', que rompería el rango.
  CONSTRAINT temporadas_fechas CHECK (desde >= DATE '2020-01-01' AND hasta <= DATE '2100-12-31'
    AND hasta >= desde AND hasta - desde < 366),
  CONSTRAINT temporadas_sin_cruces EXCLUDE USING gist (
    empresa_id WITH =, sede_id WITH =, daterange(desde, hasta, '[]') WITH &&)
);
--> statement-breakpoint
-- Un tipo sin fila aquí usa su tarifa base en esa temporada.
CREATE TABLE IF NOT EXISTS public.precios_temporada (
  empresa_id uuid NOT NULL,
  sede_id uuid NOT NULL,
  temporada_id uuid NOT NULL,
  tipo_id uuid NOT NULL,
  precio numeric(18,2) NOT NULL,
  PRIMARY KEY (empresa_id, sede_id, temporada_id, tipo_id),
  CONSTRAINT precios_temporada_precio CHECK (precio BETWEEN 1000 AND 100000000 AND precio = trunc(precio)),
  CONSTRAINT precios_temporada_temporada FOREIGN KEY (empresa_id, sede_id, temporada_id)
    REFERENCES public.temporadas (empresa_id, sede_id, id) ON DELETE CASCADE,
  CONSTRAINT precios_temporada_tipo FOREIGN KEY (empresa_id, sede_id, tipo_id)
    REFERENCES public.tipos_habitacion (empresa_id, sede_id, id) ON DELETE CASCADE
);
--> statement-breakpoint
-- Para el borrado en cascada de un tipo.
CREATE INDEX IF NOT EXISTS precios_temporada_por_tipo
  ON public.precios_temporada (empresa_id, sede_id, tipo_id);
--> statement-breakpoint
-- Lectura en las sedes del contexto; cambios y borrados solo en la activa (#187, ADR-0005 §4).
DO $$
DECLARE
  tabla text;
BEGIN
  FOREACH tabla IN ARRAY ARRAY['tarifas_base', 'temporadas', 'precios_temporada'] LOOP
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
-- La tarifa base se cambia, no se quita: por eso no lleva DELETE. Las llaves no se cambian nunca.
GRANT SELECT, INSERT (empresa_id, sede_id, tipo_id, precio), UPDATE (precio)
  ON public.tarifas_base TO gesthor_app;
--> statement-breakpoint
GRANT SELECT, INSERT (empresa_id, sede_id, id, nombre, desde, hasta), UPDATE (nombre, desde, hasta), DELETE
  ON public.temporadas TO gesthor_app;
--> statement-breakpoint
GRANT SELECT, INSERT (empresa_id, sede_id, temporada_id, tipo_id, precio), UPDATE (precio), DELETE
  ON public.precios_temporada TO gesthor_app;
