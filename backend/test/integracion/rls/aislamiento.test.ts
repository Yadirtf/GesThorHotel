import { afterAll, beforeAll } from 'vitest';
import { conectarBasePrueba } from '../base-datos-prueba';
import { probarAislamiento } from './probar-aislamiento';
import { sembrarEmpresas, sembrarSedes } from './semillas';
import { TABLAS_AISLADAS } from './tablas-aisladas';

/**
 * Cada tabla registrada en TABLAS_AISLADAS, más dos tablas de ejemplo con la plantilla de ADR-0005
 * (una de empresa y una de sede) que se crean y se borran aquí.
 */
const admin = conectarBasePrueba();

/** Cambiar y borrar, solo en la sede activa (#187). */
const restrictivas = (nombre: string) =>
  ['UPDATE', 'DELETE']
    .map(
      (comando) => `CREATE POLICY en_sede_activa_${comando.toLowerCase()} ON public.${nombre}
        AS RESTRICTIVE FOR ${comando} TO gesthor_app, gesthor_worker, gesthor_lectura
        USING (sede_id = public.app_sede_id());`,
    )
    .join('\n');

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
    CREATE POLICY aislamiento ON public.${nombre} FOR ALL
      TO gesthor_app, gesthor_worker, gesthor_lectura
      USING (empresa_id = public.app_empresa_id() ${lectura})
      WITH CHECK (empresa_id = public.app_empresa_id() ${escritura});
    ${conSede ? restrictivas(nombre) : ''}
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.${nombre} TO gesthor_app;`;
};

beforeAll(async () => {
  await sembrarEmpresas();
  await sembrarSedes();
  await admin.pool.query(
    `DROP TABLE IF EXISTS public.prueba_empresa, public.prueba_sede;
     ${crearTabla('prueba_empresa', false)} ${crearTabla('prueba_sede', true)}`,
  );
});

afterAll(async () => {
  await admin.pool.query('DROP TABLE IF EXISTS public.prueba_empresa, public.prueba_sede');
  await admin.pool.end();
});

TABLAS_AISLADAS.filter((t) => t.pruebaPropia === undefined).forEach(probarAislamiento);
probarAislamiento({ tabla: 'prueba_empresa', conSede: false, columnas: { nombre: 'Huésped A' } });
probarAislamiento({ tabla: 'prueba_sede', conSede: true, columnas: { nombre: 'Habitación 101' } });
