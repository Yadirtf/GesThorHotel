import { randomInt, randomUUID } from 'node:crypto';
import { sembrarHabitacion, sembrarTipo } from './semillas';
import { sembrarBloqueo, sembrarGrupo } from './sembrar-bloqueo';
import type { TablaAislada } from './probar-aislamiento';

export const TABLAS_GRUPOS: readonly TablaAislada[] = [
  // Grupos (#93): lo que se vendió junto. Nadie los cambia ni los borra.
  {
    tabla: 'grupos',
    conSede: true,
    columnas: () => Promise.resolve({ id: randomUUID(), numero: randomInt(1000, 2_000_000_000) }),
    columnaEditable: 'numero',
    sinCambiar: true,
    sinBorrar: true,
  },
  // Lo apartado para un grupo: se prorroga o se suelta; ni se borra ni cambia de habitación.
  {
    tabla: 'bloqueos',
    conSede: true,
    columnas: async (empresaId, sedeId) => ({
      id: randomUUID(),
      grupo_id: await sembrarGrupo(empresaId, sedeId),
      ...{ entrada: '2099-01-10', salida: '2099-01-12', hasta: '2099-01-09' },
    }),
    columnaEditable: 'hasta',
    sinBorrar: true,
  },
  {
    tabla: 'habitaciones_apartadas',
    conSede: true,
    columnas: async (empresaId, sedeId) => ({
      bloqueo_id: await sembrarBloqueo(empresaId, sedeId),
      habitacion_id: await sembrarHabitacion(empresaId, sedeId),
      tipo_id: await sembrarTipo(empresaId, sedeId),
    }),
    columnaId: 'habitacion_id',
    // Solo se puede confirmar, y una vez: lo prueba confirmar-apartadas.test.ts.
    columnaEditable: 'tipo_id',
    sinCambiar: true,
    sinBorrar: true,
  },
];
