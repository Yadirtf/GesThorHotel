import { exito } from '@gesthor/dominio';

import { CON_SESION, type Manejadores } from './app-falsa';
import { ANA, SEDE_A, SEDE_B } from './datos-equipo';

// Datos de ejemplo de los flujos de habitaciones (solo pruebas).
export const PISO_1 = '10000000-0000-4000-8000-000000000001';
export const DOBLE = '20000000-0000-4000-8000-000000000001';
export const H101 = '30000000-0000-4000-8000-000000000101';
export const H102 = '30000000-0000-4000-8000-000000000102';

const permisos = ['habitaciones.gestionar'];
export const accesoHabitaciones = {
  miembroId: ANA,
  esDueno: false,
  sedes: [{ sedeId: SEDE_A, nombre: 'Centro', rol: 'administrador', permisos }],
};
export const accesoDosSedes = {
  ...accesoHabitaciones,
  sedes: [
    ...accesoHabitaciones.sedes,
    { sedeId: SEDE_B, nombre: 'Playa', rol: 'administrador', permisos },
  ],
};

export const matrimonial = {
  tipoId: DOBLE,
  nombre: 'Matrimonial',
  capacidad: 2,
  camas: { doble: 1 },
  amenidades: ['televisor'],
};
export const h101 = {
  habitacionId: H101,
  numero: '101',
  tipoId: DOBLE,
  pisoId: PISO_1,
  estado: 'activa',
};
export const h102 = { ...h101, habitacionId: H102, numero: '102', estado: 'inactiva' };
export const VACIO = { pisos: [], tipos: [], habitaciones: [] };
export const CENTRO = {
  pisos: [{ pisoId: PISO_1, nombre: 'Piso 1' }],
  tipos: [matrimonial],
  habitaciones: [h101, h102],
};

interface Sede {
  pisos: object[];
  tipos: object[];
  habitaciones: object[];
}

/** Una sede que recuerda lo que se agrega, para seguir el camino completo. */
export function sedeViva(inicial: Sede = VACIO): Manejadores {
  const sede = { ...inicial };
  return {
    ...CON_SESION,
    'GET /api/v1/mi-acceso': () => exito(accesoHabitaciones),
    'GET /api/v1/habitaciones': () => exito({ ...sede }),
    'POST /api/v1/tipos-habitacion': (cuerpo) => {
      sede.tipos = [...sede.tipos, cuerpo as object];
      return exito(cuerpo);
    },
    'POST /api/v1/habitaciones': (cuerpo) => {
      const { tipoId, piso, habitaciones } = cuerpo as {
        tipoId: string;
        piso: { pisoId: string; nombre?: string } | null;
        habitaciones: object[];
      };
      if (piso?.nombre) sede.pisos = [...sede.pisos, piso];
      const creadas = habitaciones.map((h) => ({
        ...h,
        tipoId,
        pisoId: piso?.pisoId ?? null,
        estado: 'activa',
      }));
      sede.habitaciones = [...sede.habitaciones, ...creadas];
      return exito({ habitaciones: creadas });
    },
  };
}
