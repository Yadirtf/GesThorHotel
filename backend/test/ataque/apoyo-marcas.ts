import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { espera, HOY, MIAS, rutaTarea } from './apoyo-reparto';
import type { Empleado } from './apoyo-reservas';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques a marcar sin señal (#104, ADR-0038): ver, marcar tarde y lo que quedó guardado. */
export interface Vista {
  readonly habitacionId: string;
  readonly estado: string;
  readonly cambioId: string | null;
}
export async function ver(llamar: Llamar, id: string): Promise<Vista> {
  const r = await llamar('GET', MIAS);
  espera(r, 200, undefined, 'mis tareas');
  const tarea = (r.json?.tareas as Vista[]).find((t) => t.habitacionId === id);
  if (!tarea) throw new Error('No está en su lista');
  return tarea;
}

export const guardada = (sobre: unknown, cambios: Record<string, unknown> = {}) => ({
  estado: 'limpia' as unknown,
  operacionId: randomUUID() as string,
  sobre,
  fecha: HOY as unknown,
  ...cambios,
});
export const enviar = (llamar: Llamar, id: string, marca: unknown): Promise<Respuesta> =>
  llamar('PUT', rutaTarea(id), marca);
/** Mira y guarda la marca, como si se quedara sin señal ahí. */
export async function pendiente(llamar: Llamar, id: string) {
  const { cambioId } = await ver(llamar, id);
  return { ...guardada(cambioId), sobre: cambioId };
}

export const niega = (r: Respuesta, codigo: string, muestra = codigo): void =>
  espera(r, codigo === 'limpieza.tarea_no_encontrada' ? 404 : 409, codigo, muestra);
export const CAMBIO = 'limpieza.estado_cambio';
export const NO_ESTA = 'limpieza.tarea_no_encontrada';
export const OTRO_DIA = 'limpieza.tarea_de_otro_dia';

interface Fila {
  readonly estado: string;
  readonly cambio: string;
}
/** Lo guardado, como superusuario. */
export const enBase = async (id: string): Promise<Fila | undefined> =>
  (
    await consultar<Fila>(
      'SELECT estado, cambio_id AS cambio FROM estados_habitacion WHERE habitacion_id = $1',
      [id],
    )
  )[0];

/** Esa persona la tiene hoy, sin gastar el tope de quien reparte. */
export const encargar = ({ miembroId }: Pick<Empleado, 'miembroId'>, ids: readonly string[]) =>
  consultar(
    `INSERT INTO asignaciones_limpieza (empresa_id, sede_id, fecha, habitacion_id, miembro_id)
     SELECT empresa_id, sede_id, $3::date, id, $2 FROM habitaciones WHERE id = ANY($1::uuid[])
     ON CONFLICT ON CONSTRAINT asignaciones_limpieza_pkey DO UPDATE SET miembro_id = excluded.miembro_id`,
    [ids, miembroId, HOY],
  );

export const quedo = async (id: string, estado: string, muestra = ''): Promise<void> => {
  expect((await enBase(id))?.estado, muestra).toBe(estado);
};
