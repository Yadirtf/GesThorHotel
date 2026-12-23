-- Buscar huéspedes por nombre y ver sus reservas (#84, ADR-0015). Compatible con la API anterior: solo agrega.
-- reservas primero: al revés podría cruzarse en bloqueo con una venta, que toca reservas y luego lee huespedes.
-- Reescribe huespedes mientras nadie más la toca: con 50.000 fichas, menos de medio segundo. Con muchas más, columna normal,
-- copia por lotes e índice CONCURRENTLY.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS reservas_por_huesped
  ON public.reservas (empresa_id, huesped_id) WHERE huesped_id IS NOT NULL;
--> statement-breakpoint
-- Minúsculas, sin tildes y con un espacio delante de cada palabra: « mar» encuentra el comienzo de cualquiera. La usan
-- la columna y la búsqueda, para que lo guardado y lo escrito se comparen igual.
CREATE OR REPLACE FUNCTION public.nombre_para_buscar(texto text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE SECURITY INVOKER SET search_path = pg_catalog
  AS $$ SELECT ' ' || btrim(regexp_replace(lower(regexp_replace(normalize(texto, NFD),
    '[\u0300-\u036f]', '', 'g')), '[^[:alnum:]]+', ' ', 'g')) $$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.nombre_para_buscar(text) FROM PUBLIC;
--> statement-breakpoint
-- También hace falta para guardar: la columna se calcula con el permiso de quien escribe.
GRANT EXECUTE ON FUNCTION public.nombre_para_buscar(text) TO gesthor_app;
--> statement-breakpoint
ALTER TABLE public.huespedes ADD COLUMN IF NOT EXISTS nombre_busqueda text NOT NULL
  GENERATED ALWAYS AS (public.nombre_para_buscar(nombres || ' ' || coalesce(apellidos, ''))) STORED;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS huespedes_por_nombre
  ON public.huespedes (empresa_id, nombre_busqueda, id);
