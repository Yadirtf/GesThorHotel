-- Gestionar las sedes del hotel (#63): el dueño crea, edita, desactiva y reactiva sedes. Paso 1 de 2.
--   municipio_codigo: código DIVIPOLA de 5 dígitos (DANE), el dato que pedirán la DIAN (#44) y el reporte al
--     MinCIT (#105). La lista vive en @gesthor/dominio y la API la valida. Queda opcional en este paso: las
--     sedes ya creadas solo tienen el texto `ciudad` y el dueño elige su municipio al editarlas; el registro
--     ya lo escribe. El paso 2 (NOT NULL y borrar `ciudad`) va cuando ninguna versión desplegada use `ciudad`
--     (issue del paso 2, ver el PR de #63).
--   rnt: Registro Nacional de Turismo de la sede (Ley 2068 de 2020), opcional hasta que el hotel lo tenga.
--   estado: una sede inactiva no aparece en el acceso de nadie (ni en el selector, ni en invitaciones); sus
--     roles se conservan para cuando se reactive. Nada se borra.
-- La zona horaria queda fija en America/Bogota: el producto es para Colombia y no hay pantalla para cambiarla.
-- El NIT es de la empresa y la resolución de facturación vive en CONTA (#44, #107, #108): no van aquí.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE public.sedes
  ADD COLUMN IF NOT EXISTS municipio_codigo text CHECK (municipio_codigo ~ '^[0-9]{5}$'),
  ADD COLUMN IF NOT EXISTS rnt text CHECK (rnt ~ '^[0-9]{1,10}$'),
  ADD COLUMN IF NOT EXISTS estado text NOT NULL DEFAULT 'activa' CHECK (estado IN ('activa', 'inactiva'));
--> statement-breakpoint
ALTER TABLE public.sedes DROP CONSTRAINT IF EXISTS sedes_zona_colombia;
--> statement-breakpoint
ALTER TABLE public.sedes ADD CONSTRAINT sedes_zona_colombia
  CHECK (zona_horaria = 'America/Bogota') NOT VALID;
--> statement-breakpoint
ALTER TABLE public.sedes VALIDATE CONSTRAINT sedes_zona_colombia;
--> statement-breakpoint
-- Dos sedes del mismo hotel no se llaman igual (sin importar mayúsculas) ni comparten RNT.
CREATE UNIQUE INDEX IF NOT EXISTS sedes_nombre_unico ON public.sedes (empresa_id, lower(btrim(nombre)));
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS sedes_rnt_unico ON public.sedes (empresa_id, rnt) WHERE rnt IS NOT NULL;
--> statement-breakpoint
-- La aplicación ya no cambia habitaciones (#160) ni la zona horaria; sí nombre, municipio, RNT y estado.
REVOKE UPDATE (habitaciones, zona_horaria) ON public.sedes FROM gesthor_app;
--> statement-breakpoint
GRANT UPDATE (municipio_codigo, rnt, estado) ON public.sedes TO gesthor_app;
