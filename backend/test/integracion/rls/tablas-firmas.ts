import { randomUUID } from 'node:crypto';
import { conectarBasePrueba } from '../base-datos-prueba';
import type { TablaAislada } from './probar-aislamiento';
import { SEMBRAR_ESTADIA } from './sembrar-estadia';
import { sembrarHabitacion, sembrarHuesped, sembrarResponsable } from './semillas';

/** Alguien alojado que autorizó sus datos, como administrador: lo único que se puede firmar. */
export async function sembrarLlegada(empresaId: string, sedeId: string): Promise<string> {
  const habitacionId = await sembrarHabitacion(empresaId, sedeId);
  const huespedId = await sembrarHuesped(empresaId);
  const responsable = 1_000_000 + Math.floor(Math.random() * 1e9);
  await sembrarResponsable(empresaId, responsable);
  const admin = conectarBasePrueba();
  try {
    const id = randomUUID();
    const { rows } = await admin.pool.query<{ id: string; reservaId: string }>(SEMBRAR_ESTADIA, [
      ...[empresaId, habitacionId],
      ...['2027-01-10', '2027-01-12'],
    ]);
    await admin.pool.query(
      `INSERT INTO public.autorizaciones_huesped
         (empresa_id, huesped_id, numero, decision, version_texto, responsable, canal, tomada_por)
       VALUES ($1, $2, 1, 'otorgada', '2026-12-25', $3, 'presencial', $2)`,
      [empresaId, huespedId, responsable],
    );
    await admin.pool.query(
      `INSERT INTO public.llegadas (empresa_id, sede_id, id, reserva_id, huesped_id, primera_noche)
       VALUES ($1, $2, $3, $4, $5, '2027-01-10')`,
      [empresaId, sedeId, id, rows[0]!.reservaId, huespedId],
    );
    await admin.pool.query('UPDATE public.estadias SET llegada_id = $2 WHERE id = $1', [
      rows[0]!.id,
      id,
    ]);
    return id;
  } finally {
    await admin.pool.end();
  }
}

/** La firma de llegada (#98, ADR-0032): lo firmado no se cambia ni se borra. */
export const TABLAS_FIRMAS: readonly TablaAislada[] = [
  {
    tabla: 'firmas_llegada',
    conSede: true,
    columnas: async (empresaId, sedeId) => ({
      llegada_id: await sembrarLlegada(empresaId, sedeId),
      autorizacion: 1,
      cifrado: Buffer.alloc(120, 7),
      llave: '0123456789abcdef',
    }),
    columnaId: 'llegada_id',
    columnaEditable: 'llave',
    sinCambiar: true,
    sinBorrar: true,
  },
];
