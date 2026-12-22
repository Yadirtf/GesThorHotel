-- Precio según las personas (#194). Todo NULL = precio fijo, como hasta ahora.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
-- precio_una: si entra una sola. precio_adicional: por cada persona sobre personas_incluidas, que cubre `precio`.
-- El tope es la capacidad del tipo, que es de habitaciones: aquí solo su máximo (20).
DO $$
DECLARE
  tabla text;
BEGIN
  FOREACH tabla IN ARRAY ARRAY['tarifas_base', 'precios_temporada'] LOOP
    EXECUTE format('ALTER TABLE public.%1$I
      ADD COLUMN IF NOT EXISTS precio_una numeric(18,2),
      ADD COLUMN IF NOT EXISTS personas_incluidas smallint,
      ADD COLUMN IF NOT EXISTS precio_adicional numeric(18,2),
      DROP CONSTRAINT IF EXISTS %2$I,
      DROP CONSTRAINT IF EXISTS %3$I,
      ADD CONSTRAINT %2$I CHECK (precio_una IS NULL OR (precio_una >= 1000 AND precio_una < precio
        AND precio_una = trunc(precio_una) AND personas_incluidas IS DISTINCT FROM 1)),
      ADD CONSTRAINT %3$I CHECK (
        (personas_incluidas IS NULL AND precio_adicional IS NULL)
        OR (personas_incluidas IS NOT NULL AND precio_adicional IS NOT NULL
          AND personas_incluidas BETWEEN 1 AND 19
          AND precio_adicional BETWEEN 1000 AND 100000000 AND precio_adicional = trunc(precio_adicional)))',
      tabla, tabla || '_precio_una', tabla || '_adicional');
    EXECUTE format('GRANT INSERT (precio_una, personas_incluidas, precio_adicional),
      UPDATE (precio_una, personas_incluidas, precio_adicional) ON public.%I TO gesthor_app', tabla);
  END LOOP;
END
$$;
