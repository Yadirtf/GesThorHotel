import { randomUUID } from 'node:crypto';
import type { TablaAislada } from './probar-aislamiento';
import { cerrarImportaciones, sembrarHabitacion, sembrarTipo } from './semillas';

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
  {
    tabla: 'asignaciones_limpieza',
    conSede: true,
    columnas: async (empresaId, sedeId) => ({
      habitacion_id: await sembrarHabitacion(empresaId, sedeId),
      fecha: '2026-12-23',
    }),
    columnaId: 'habitacion_id',
    columnaEditable: 'miembro_id',
    sinBorrar: true,
  },
  // Solo cabe una pendiente por sede: la anterior se cierra antes de crear otra.
  {
    tabla: 'importaciones_habitaciones',
    conSede: true,
    columnas: async (empresaId, sedeId) => {
      await cerrarImportaciones(empresaId, sedeId);
      return {
        id: randomUUID(),
        cuantas: 1,
        huella: 'a'.repeat(64),
        filas: '[{"numero":"1","tipo":"Doble","piso":null}]',
        creada_en: '2026-12-23T00:00:00Z',
      };
    },
    columnaEditable: 'estado',
  },
  // La escribe un disparador al cambiar de habitación (#103): cambio-habitacion-despues.test.ts.
  {
    tabla: 'habitaciones_dejadas',
    conSede: true,
    pruebaPropia: '../cambio-habitacion-despues.test.ts',
  },
];
