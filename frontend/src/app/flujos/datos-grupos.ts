import { exito } from '@gesthor/dominio';

import type { Manejadores } from './app-falsa';
import {
  conReservas,
  cotiza,
  COTIZAR,
  DOBLE,
  FAMILIAR,
  familiar,
  reservaDe,
  tipoDe,
} from './datos-reservas';

// Datos de ejemplo de los flujos de grupos (solo pruebas).
export const CREAR_GRUPO = 'POST /api/v1/grupos';
export const AGREGAR = 'POST /api/v1/grupos/{grupoId}/reservas';
export const GRUPOS = 'GET /api/v1/grupos';
export const GRUPO = 'GET /api/v1/grupos/{grupoId}';
export const G = '70000000-0000-4000-8000-000000000001';

interface Pedido {
  readonly grupoId?: string;
  readonly responsableId?: string | null;
  readonly entrada: string;
  readonly salida: string;
  readonly totalVisto: string;
  readonly habitaciones: readonly { reservaId: string; tipoId: string; personas: number }[];
}

export const grupoDe = (cuantas = 2, responsable: string | null = 'Luz Marina Pérez') => {
  const grupo = { grupoId: G, numero: 12, responsable };
  return {
    ...grupo,
    total: `${180_000 * cuantas}.00`,
    reservas: Array.from({ length: cuantas }, (_, i) =>
      reservaDe({
        reservaId: `40000000-0000-4000-8000-00000000000${i}`,
        numero: 1042 + i,
        huesped: null,
        grupo,
      }),
    ),
  };
};

/** Doble a 150.000 con una persona y 180.000 con dos; Familiar a 320.000. */
export const segunPersonas =
  (libres = 5): Manejadores[string] =>
  (c, p, consulta) =>
    cotiza([
      consulta?.['personas'] === undefined || Number(consulta['personas']) > 2
        ? tipoDe({ libres, problema: 'no-caben', total: null })
        : tipoDe({ libres, total: Number(consulta['personas']) === 1 ? '150000.00' : '180000.00' }),
      familiar({ libres: 2 }),
    ])(c, p, consulta);

/** La API vende lo que le pidan y luego lo devuelve. */
export function conGrupos(cambio: Manejadores = {}): Manejadores {
  let guardado = grupoDe();
  const vender = (cuerpo: unknown) => {
    const { habitaciones, grupoId = G, responsableId = 'x' } = cuerpo as Pedido;
    const previas = responsableId === 'x' ? guardado.reservas : [];
    const grupo = { grupoId, numero: 12, responsable: responsableId ? 'Luz Marina Pérez' : null };
    guardado = {
      ...grupo,
      total: '680000.00',
      reservas: [
        ...previas,
        ...habitaciones.map(({ reservaId, personas, tipoId }, i) =>
          reservaDe({
            ...{ reservaId, personas, grupo, huesped: null },
            numero: 1042 + previas.length + i,
            tipo: tipoId === DOBLE ? 'Doble' : tipoId === FAMILIAR ? 'Familiar' : 'Otra',
          }),
        ),
      ],
    };
    return exito(guardado);
  };
  return {
    ...conReservas(),
    [COTIZAR]: segunPersonas(),
    [CREAR_GRUPO]: vender,
    [AGREGAR]: vender,
    [GRUPO]: () => exito(guardado),
    [GRUPOS]: () => exito({ grupos: [], hayMas: false }),
    ...cambio,
  };
}
