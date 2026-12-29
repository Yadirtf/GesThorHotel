import { exito, sumarDias } from '@gesthor/dominio';

import type { Manejadores } from './app-falsa';
import { conReservas, DOBLE, FAMILIAR, HOY } from './datos-reservas';

// Datos de ejemplo de los flujos del calendario (solo pruebas).
export const CALENDARIO = 'GET /api/v1/calendario';
export const dia = (n: number) => sumarDias(HOY, n);
const PISO = '50000000-0000-4000-8000-000000000001';
export const H202 = '60000000-0000-4000-8000-000000000202';

export const estadiaDe = (cambio: object = {}) => ({
  reservaId: '40000000-0000-4000-8000-000000000001',
  numero: 1042,
  huesped: 'Luz Marina Pérez' as string | null,
  grupo: null as object | null,
  entrada: dia(0),
  salida: dia(2),
  version: 1,
  personas: 2,
  tipoVendidoId: null as string | null,
  yaSalio: false,
  alojado: false,
  habitacionDesde: null as string | null,
  ...cambio,
});
/** Guardada para un grupo desde hoy, sin vender. */
export const apartadaDe = (cambio: object = {}) => ({
  bloqueoId: 'b1',
  grupo: {
    grupoId: '70000000-0000-4000-8000-000000000001',
    numero: 12,
    responsable: 'Luz Marina Pérez',
  },
  entrada: dia(0),
  salida: dia(2),
  hasta: dia(0),
  ...cambio,
});
export const habitacionDe = (numero: string, estadias: readonly object[] = [], cambio = {}) => ({
  habitacionId: `60000000-0000-4000-8000-000000000${numero}`,
  numero,
  pisoId: PISO as string | null,
  tipoId: DOBLE,
  estado: 'limpia',
  estadias,
  apartadas: [] as readonly object[],
  dejadas: [] as readonly object[],
  ...cambio,
});

export const calendarioDe =
  (habitaciones: readonly object[]) =>
  (_c: unknown, _p: unknown, consulta?: Readonly<Record<string, string>>) => {
    const desde = consulta?.['desde'] ?? HOY;
    return exito({
      ...{ hoy: HOY, desde, hasta: sumarDias(desde as typeof HOY, Number(consulta?.['noches'])) },
      pisos: [{ pisoId: PISO, nombre: 'Piso 2' }],
      tipos: [
        { tipoId: DOBLE, nombre: 'Doble', capacidad: 2 },
        { tipoId: FAMILIAR, nombre: 'Familiar', capacidad: 5 },
      ],
      habitaciones,
    });
  };

export const conCalendario = (
  habitaciones: readonly object[],
  ...permisos: string[]
): Manejadores => ({
  ...conReservas(...permisos),
  [CALENDARIO]: calendarioDe(habitaciones),
});

/** jsdom no tiene matchMedia: la pantalla mide lo que se diga aquí, en rem. */
export const conAncho = (rem: number) => (condicion: string) => ({
  matches: rem >= Number(/min-width: (\d+)rem/.exec(condicion)?.[1] ?? Infinity),
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
});
