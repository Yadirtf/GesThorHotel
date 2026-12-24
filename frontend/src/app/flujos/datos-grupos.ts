import { exito, sumarDias } from '@gesthor/dominio';

import type { Manejadores } from './app-falsa';
import {
  conReservas,
  cotiza,
  COTIZAR,
  DOBLE,
  FAMILIAR,
  familiar,
  HOY,
  reservaDe,
  tipoDe,
} from './datos-reservas';

// Datos de ejemplo de los flujos de grupos (solo pruebas).
export const CREAR_GRUPO = 'POST /api/v1/grupos';
export const AGREGAR = 'POST /api/v1/grupos/{grupoId}/reservas';
export const GRUPOS = 'GET /api/v1/grupos';
export const GRUPO = 'GET /api/v1/grupos/{grupoId}';
export const APARTAR = 'POST /api/v1/bloqueos';
export const PLAZO = 'PUT /api/v1/bloqueos/{bloqueoId}/plazo';
export const LIBERAR = 'POST /api/v1/bloqueos/{bloqueoId}/liberacion';
const NIT_ANDINOS = '900123456-8';
export const G = '70000000-0000-4000-8000-000000000001';

interface Pedido {
  readonly grupoId?: string;
  readonly responsableId?: string | null;
  readonly companiaId?: string;
  readonly entrada: string;
  readonly salida: string;
  readonly totalVisto: string;
  readonly habitaciones: readonly { reservaId: string; tipoId: string; personas: number }[];
}

export const grupoDe = (cuantas = 2, responsable: string | null = 'Luz Marina Pérez') => {
  const grupo = { grupoId: G, numero: 12, responsable };
  return {
    ...grupo,
    empresa: null as object | null,
    total: `${180_000 * cuantas}.00`,
    apartadas: [] as readonly object[],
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
    const { habitaciones, grupoId = G, responsableId = 'x', companiaId } = cuerpo as Pedido;
    const previas = responsableId === 'x' ? guardado.reservas : [];
    const persona = responsableId ? 'Luz Marina Pérez' : null;
    const responsable = companiaId ? 'Transportes Andinos' : persona;
    const grupo = { grupoId, numero: 12, responsable };
    guardado = {
      ...grupo,
      empresa: companiaId ? { companiaId, nit: NIT_ANDINOS, archivada: false } : guardado.empresa,
      total: '680000.00',
      apartadas: guardado.apartadas,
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

export const loteDe = (cambio: object = {}) => ({
  bloqueoId: 'b1',
  entrada: sumarDias(HOY, 10),
  salida: sumarDias(HOY, 12),
  hasta: sumarDias(HOY, 3),
  habitaciones: [
    { tipoId: DOBLE, tipo: 'Doble', cuantas: 2 },
    { tipoId: FAMILIAR, tipo: 'Familiar', cuantas: 1 },
  ],
  ...cambio,
});

interface PorApartar {
  readonly bloqueoId: string;
  readonly grupoId: string;
  readonly responsableId?: string | null;
  readonly entrada: string;
  readonly salida: string;
  readonly hasta: string;
  readonly habitaciones: readonly { tipoId: string; cuantas: number }[];
}

/** La API aparta lo que le pidan y luego lo devuelve. */
export function conApartadas(cambio: Manejadores = {}): Manejadores {
  let guardado: object = grupoDe();
  return {
    ...conGrupos(),
    [GRUPO]: () => exito(guardado),
    [APARTAR]: (cuerpo) => {
      const { grupoId, responsableId, habitaciones, ...fechas } = cuerpo as PorApartar;
      const base =
        responsableId === undefined
          ? grupoDe()
          : { ...grupoDe(0, responsableId ? 'Luz Marina Pérez' : null), grupoId };
      const { bloqueoId, entrada, salida, hasta } = fechas;
      const lote = {
        ...{ bloqueoId, entrada, salida, hasta },
        habitaciones: habitaciones.map(({ tipoId, cuantas }) => ({
          tipoId,
          tipo: tipoId === DOBLE ? 'Doble' : 'Familiar',
          cuantas,
        })),
      };
      guardado = { ...base, apartadas: [lote] };
      return exito(guardado);
    },
    ...cambio,
  };
}
