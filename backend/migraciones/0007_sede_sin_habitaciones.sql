-- La sede deja de guardar un número de habitaciones declarado en el registro (#160).
--   Ese número no tenía uso y competiría con las fuentes de verdad que vienen:
--   - lo que el hotel declara para cotizar va en la orden de alta (#75), con la versión del catálogo;
--   - las habitaciones de la sede son filas de la tabla del inventario (#65), y se cuentan;
--   - el cobro de cada ciclo cuenta el inventario y guarda las facturadas (ADR-0011).
-- El permiso de columna de gesthor_app sobre sedes.habitaciones se va con la columna.
-- El registro está cerrado en producción (REGISTRO_ABIERTO=no), así que el intervalo en que la API anterior
-- aún escribe la columna no afecta a nadie. Con el registro abierto, un borrado así iría en dos pasos.
-- Tope de espera del bloqueo: si otra transacción tiene la tabla, falla en vez de encolar todo lo de sedes.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE public.sedes DROP COLUMN IF EXISTS habitaciones;
