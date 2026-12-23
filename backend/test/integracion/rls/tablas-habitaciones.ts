import { randomUUID } from 'node:crypto';
import type { TablaAislada } from './probar-aislamiento';
import { sembrarHabitacion, sembrarTipo } from './semillas';

const corto = () => randomUUID().slice(0, 8).toUpperCase();

/** Inventario de la sede (#65) y el estado del día de cada habitación (#81). */
export const TABLAS_HABITACIONES: readonly TablaAislada[] = [
  {
    tabla: 'pisos',
    conSede: true,
    columnas: () => Promise.resolve({ id: randomUUID(), nombre: `Piso ${corto()}` }),
    columnaEditable: 'nombre',
  },
  {
    tabla: 'tipos_habitacion',
    conSede: true,
    columnas: () =>
      Promise.resolve({
        id: randomUUID(),
        nombre: `Tipo ${corto()}`,
        capacidad: 2,
        camas: '{"doble":1}',
        amenidades: '{}',
      }),
    columnaEditable: 'nombre',
  },
  {
    tabla: 'habitaciones',
    conSede: true,
    columnas: async (empresaId, sedeId) => ({
      id: randomUUID(),
      numero: corto(),
      tipo_id: await sembrarTipo(empresaId, sedeId),
    }),
    columnaEditable: 'numero',
  },
  // Solo se borra con su habitación.
  {
    tabla: 'estados_habitacion',
    conSede: true,
    columnas: async (empresaId, sedeId) => ({
      habitacion_id: await sembrarHabitacion(empresaId, sedeId),
      estado: 'sucia',
    }),
    columnaId: 'habitacion_id',
    columnaEditable: 'estado',
    sinBorrar: true,
  },
];
