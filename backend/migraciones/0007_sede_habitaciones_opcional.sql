-- La sede deja de pedir un número de habitaciones en el registro (#160). Paso 1 de 2.
--   Ese número no tenía uso y competiría con las fuentes de verdad que vienen:
--   - lo que el hotel declara para cotizar va en la orden de alta (#75), con la versión del catálogo;
--   - las habitaciones de la sede son filas de la tabla del inventario (#65), y se cuentan;
--   - el cobro de cada ciclo cuenta el inventario y guarda las facturadas (ADR-0011).
-- El registro está abierto en producción y las migraciones corren antes de que la API nueva quede en
-- línea: si aquí se borrara la columna, la API anterior fallaría al registrar durante el despliegue. Por
-- eso este paso solo la vuelve opcional (la API nueva ya no la escribe) y el borrado va en una migración
-- posterior (#162), cuando ninguna versión desplegada la use.
-- Tope de espera del bloqueo: si otra transacción tiene la tabla, falla en vez de encolar todo lo de sedes.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE public.sedes ALTER COLUMN habitaciones DROP NOT NULL;
