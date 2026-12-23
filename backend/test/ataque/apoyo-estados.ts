import { expect, inject } from 'vitest';
import { consultar, HABITACIONES, limpio } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { type Empleado, recepcionistas } from './apoyo-reservas';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques al estado del día (#81): personal de cada rol, marcar, el tablero y lo que quedó escrito. */
export const TABLERO = `${HABITACIONES}/estados`;
export const rutaEstado = (id: string): string => `${HABITACIONES}/${id}/estado`;
export type Estado = 'sucia' | 'limpia' | 'inspeccionada' | 'fuera-de-servicio';
export type Rol = 'administrador' | 'recepcion' | 'ama-de-llaves' | 'mantenimiento' | 'contador';

/** La tabla y sus restricciones: ni en una respuesta ni en el registro. */
export const FUGA_ESTADOS =
  /estados_habitacion|sesion_en_curso|sede_activa|deadlock|\b40P01\b|\b42501\b/;

export function sinRastro(r: Respuesta, estado: number, muestra: string): void {
  limpio(r, estado, muestra);
  expect(r.texto, muestra).not.toMatch(FUGA_ESTADOS);
}

/** Una cuenta nueva con ese rol en la sede. Se quita con `despedir`. */
export async function personalCon(
  rol: Rol,
  hotel: 'hotelA' | 'hotelB' = 'hotelA',
  sede?: string,
): Promise<Empleado> {
  const [e] = await recepcionistas(1, hotel, sede);
  await consultar('UPDATE roles_sede SET rol = $2 WHERE miembro_id = $1', [e!.miembroId, rol]);
  return e!;
}

export const marcar = (
  llamar: Llamar,
  id: string,
  estado: Estado,
  estadoVisto: Estado = 'sucia',
): Promise<Respuesta> => llamar('PUT', rutaEstado(id), { estado, estadoVisto });

/** Marca y falla la prueba si no da 204. */
export async function dejar(llamar: Llamar, id: string, estado: Estado, visto?: Estado) {
  sinRastro(await marcar(llamar, id, estado, visto), 204, `dejar ${estado}`);
}

/** Lo que muestra el tablero de quien llama: id → estado. */
export async function tablero(llamar: Llamar): Promise<Record<string, Estado>> {
  const r = await llamar('GET', TABLERO);
  sinRastro(r, 200, 'tablero');
  const filas = r.json?.habitaciones as { habitacionId: string; estado: Estado }[];
  return Object.fromEntries(filas.map((h) => [h.habitacionId, h.estado]));
}

/** Lo guardado de los dos hoteles y sus eventos, como superusuario, para comparar antes y después. */
export const fotoEstados = (): Promise<object[]> => {
  const { hotelA, hotelB } = inject('entorno');
  return consultar(
    `SELECT to_jsonb(e)::text AS fila FROM estados_habitacion e WHERE empresa_id = ANY($1)
      UNION ALL SELECT id::text FROM plataforma.outbox
        WHERE empresa_id = ANY($1) AND tipo = 'habitaciones.estado-cambiado' ORDER BY 1`,
    [[hotelA.empresaId, hotelB.empresaId]],
  );
};

interface Cambio {
  readonly anterior: Estado;
  readonly nuevo: Estado;
}
/** Los cambios de estado de esa habitación en la bitácora. */
export const cambiosDe = async (id: string): Promise<Cambio[]> =>
  (
    await consultar<{ carga: Cambio }>(
      `SELECT carga FROM plataforma.outbox
        WHERE tipo = 'habitaciones.estado-cambiado' AND carga->>'habitacionId' = $1
        ORDER BY ocurrido_en, registrado_en`,
      [id],
    )
  ).map(({ carga: { anterior, nuevo } }) => ({ anterior, nuevo }));

export const guardado = async (id: string): Promise<Estado | undefined> =>
  (
    await consultar<{ estado: Estado }>(
      'SELECT estado FROM estados_habitacion WHERE habitacion_id = $1',
      [id],
    )
  )[0]?.estado;

/**
 * Los cambios cuadran sin importar el orden en que se escribieron: cada estado se deja tantas veces como se llega a él,
 * salvo el primero («sucia») y el último. Un doble evento o un cambio perdido lo rompe.
 */
export function cuadran(cambios: readonly Cambio[], final: Estado): void {
  const saldo: Record<string, number> = { sucia: 1 };
  for (const { anterior, nuevo } of cambios) {
    expect(anterior).not.toBe(nuevo);
    saldo[anterior] = (saldo[anterior] ?? 0) - 1;
    saldo[nuevo] = (saldo[nuevo] ?? 0) + 1;
  }
  const quedan = Object.entries(saldo).filter(([, n]) => n !== 0);
  expect(quedan).toEqual([[final, 1]]);
}
