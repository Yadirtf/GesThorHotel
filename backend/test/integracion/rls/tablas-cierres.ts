import { conectarBasePrueba } from '../base-datos-prueba';
import type { TablaAislada } from './probar-aislamiento';

/**
 * El día que sigue en esa sede, porque la base no acepta saltos. Una sede nueva empieza 50 días antes que todas: así la
 * fecha basta para saber de quién es la fila.
 */
async function diaQueSigue(empresaId: string, sedeId: string): Promise<string> {
  const admin = conectarBasePrueba();
  try {
    const { rows } = await admin.pool.query<{ dia: string }>(
      `SELECT coalesce((SELECT max(fecha) + 1 FROM public.cierres_dia WHERE empresa_id = $1 AND sede_id = $2),
                       (SELECT min(fecha) - 50 FROM public.cierres_dia), '2025-06-01')::text AS dia`,
      [empresaId, sedeId],
    );
    return rows[0]!.dia;
  } finally {
    await admin.pool.end();
  }
}

/** El cierre del día (#109, ADR-0042): ni se reabre ni se corrige. */
export const TABLAS_CIERRES: readonly TablaAislada[] = [
  {
    tabla: 'cierres_dia',
    conSede: true,
    columnas: async (empresaId, sedeId) => ({
      fecha: await diaQueSigue(empresaId, sedeId),
      habitaciones: 12,
    }),
    columnaId: 'fecha',
    columnaEditable: 'habitaciones',
    sinCambiar: true,
    sinBorrar: true,
  },
];
