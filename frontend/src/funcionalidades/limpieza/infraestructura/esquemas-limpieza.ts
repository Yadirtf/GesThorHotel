import { z } from 'zod';

import { ESTADOS } from '../dominio/estado-limpieza';

/** El cliente HTTP exige que coincidan exactamente con el contrato generado. */
const pisos = z.array(z.object({ pisoId: z.string(), nombre: z.string() }));
const habitacion = z.object({
  habitacionId: z.string(),
  numero: z.string(),
  pisoId: z.string().nullable(),
  estado: z.enum(ESTADOS),
});
const tarea = habitacion.extend({
  situacion: z.enum(['sale', 'sigue']).nullable(),
  // La API anterior no lo manda.
  yaSalio: z.boolean().default(false),
});

export const esquemaTablero = z.object({ pisos, habitaciones: z.array(habitacion) });
export const esquemaMisTareas = z.object({ fecha: z.string(), pisos, tareas: z.array(tarea) });
export const esquemaReparto = z.object({
  fecha: z.string(),
  pisos,
  personas: z.array(z.object({ miembroId: z.string(), nombre: z.string(), camarera: z.boolean() })),
  habitaciones: z.array(tarea.extend({ asignadaA: z.string().nullable() })),
});
