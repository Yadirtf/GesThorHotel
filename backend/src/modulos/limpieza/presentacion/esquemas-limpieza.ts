import { z } from 'zod';
import { ESTADOS_DEL_DIA } from '../../habitaciones';
import { ESTADOS_DE_TAREA } from '../dominio/decidir-marca';

/** Lo máximo que cabe en un guardado: la app manda solo lo que cambió. */
export const MAXIMO_CAMBIOS = 500;

const id = z.uuid().toLowerCase();
const estado = z.enum(ESTADOS_DE_TAREA, { error: 'Elige un estado' });

export const esquemaGuardarReparto = z.strictObject({
  fecha: z.iso.date().describe('El día que se veía al repartir'),
  cambios: z
    .array(
      z.strictObject({
        habitacionId: id,
        miembroId: id.nullable().describe('Quién la limpia; null la deja sin nadie'),
        visto: id.nullable().describe('Quién aparecía al decidir'),
      }),
    )
    .min(1)
    .max(MAXIMO_CAMBIOS)
    .refine((cambios) => new Set(cambios.map((c) => c.habitacionId)).size === cambios.length, {
      error: 'Cada habitación va una sola vez',
    }),
});
export type CuerpoGuardarReparto = z.infer<typeof esquemaGuardarReparto>;

export const esquemaMarcarTarea = z.union([
  z.strictObject({ estado, estadoVisto: estado }),
  z
    .strictObject({
      estado,
      operacionId: id.describe('Uno por marca: repetir el envío no la aplica dos veces'),
      sobre: id.nullable().describe('El cambioId que se veía al marcar'),
      fecha: z.iso.date().describe('El día de la lista en que se marcó'),
    })
    .describe('Una marca que pudo esperar sin señal'),
]);
export type CuerpoMarcarTarea = z.infer<typeof esquemaMarcarTarea>;

const pisos = z.array(z.object({ pisoId: z.uuid(), nombre: z.string() }));
const tarea = z.object({
  habitacionId: z.uuid(),
  numero: z.string(),
  pisoId: z.uuid().nullable(),
  estado: z.enum(ESTADOS_DEL_DIA),
  situacion: z
    .enum(['sale', 'sigue'])
    .nullable()
    .describe('Quien durmió ahí sale hoy o sigue; null si nadie'),
  yaSalio: z.boolean().describe('Y ya hizo el check-out: se puede entrar'),
});

export const esquemaReparto = z.object({
  fecha: z.iso.date(),
  pisos,
  personas: z.array(z.object({ miembroId: z.uuid(), nombre: z.string(), camarera: z.boolean() })),
  habitaciones: z.array(tarea.extend({ asignadaA: z.uuid().nullable() })),
});
export type RespuestaReparto = z.infer<typeof esquemaReparto>;

export const esquemaMisTareas = z.object({
  fecha: z.iso.date(),
  pisos,
  tareas: z.array(
    tarea.extend({
      cambioId: z.uuid().nullable().describe('Cambia cada vez que se usa o se marca'),
    }),
  ),
});
export type RespuestaMisTareas = z.infer<typeof esquemaMisTareas>;
