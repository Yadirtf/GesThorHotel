import { afterAll, beforeAll } from 'vitest';
import { conectarBasePrueba } from '../base-datos-prueba';
import { probarAislamiento } from './probar-aislamiento';

/**
 * Tablas de ejemplo con la plantilla de ADR-0005, mientras no exista la primera tabla de negocio.
 * Cuando llegue (empresa, sede, habitación...), su prueba usa probarAislamiento igual que aquí.
 */
const admin = conectarBasePrueba();

const crearTabla = (nombre: string, conSede: boolean) => {
  const sede = conSede ? 'sede_id uuid NOT NULL,' : '';
  const lectura = conSede ? 'AND sede_id = ANY (public.app_sedes())' : '';
  const escritura = conSede ? 'AND sede_id = public.app_sede_id()' : '';
  return `
    CREATE TABLE public.${nombre} (
      empresa_id uuid NOT NULL, ${sede}
      id uuid NOT NULL DEFAULT gen_random_uuid(),
      nombre text NOT NULL,
      PRIMARY KEY (empresa_id, id)
    );
    ALTER TABLE public.${nombre} ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.${nombre} FORCE ROW LEVEL SECURITY;
    CREATE POLICY aislamiento ON public.${nombre} FOR ALL TO gesthor_app
      USING (empresa_id = public.app_empresa_id() ${lectura})
      WITH CHECK (empresa_id = public.app_empresa_id() ${escritura});
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.${nombre} TO gesthor_app;`;
};

beforeAll(async () => {
  await admin.pool.query(
    `DROP TABLE IF EXISTS public.prueba_empresa, public.prueba_sede;
     ${crearTabla('prueba_empresa', false)} ${crearTabla('prueba_sede', true)}`,
  );
});

afterAll(async () => {
  await admin.pool.query('DROP TABLE IF EXISTS public.prueba_empresa, public.prueba_sede');
  await admin.pool.end();
});

probarAislamiento({ tabla: 'prueba_empresa', conSede: false, columnas: { nombre: 'Huésped A' } });
probarAislamiento({ tabla: 'prueba_sede', conSede: true, columnas: { nombre: 'Habitación 101' } });
