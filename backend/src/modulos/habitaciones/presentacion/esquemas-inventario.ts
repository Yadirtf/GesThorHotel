import { z } from 'zod';
import { AMENIDADES, CLASES_CAMA, MAXIMO_LOTE, type ClaseCama } from '../dominio/inventario';

/** El dominio valida el contenido y marca el campo; aquí solo la forma y un tope de tamaño. */
const texto = (mensaje: string) => z.string({ error: mensaje }).max(200, { error: mensaje });
const id = z.uuid({ error: 'Id inválido' }).toLowerCase();
const numero = texto('Escribe el número de la habitación');
const nombrePiso = texto('Escribe el nombre del piso');

const porClase = <T extends z.ZodType>(cuantas: T): Record<ClaseCama, T> =>
  Object.fromEntries(CLASES_CAMA.map((clase) => [clase, cuantas])) as Record<ClaseCama, T>;

const datosTipo = {
  nombre: texto('Escribe el nombre del tipo'),
  capacidad: z.int({ error: 'Escribe cuántas personas caben' }),
  camas: z.strictObject(porClase(z.int({ error: 'Escribe cuántas camas hay' }).optional())),
  amenidades: z
    .array(z.enum(AMENIDADES, { error: 'Elige lo que tiene la habitación de la lista' }))
    .max(50),
};

/** Cuerpo de POST /api/v1/tipos-habitacion. El id lo genera la app: repetir la petición no crea otro. */
export const esquemaCrearTipo = z.strictObject({ tipoId: id, ...datosTipo });
export type CuerpoCrearTipo = z.output<typeof esquemaCrearTipo>;

/** Solo lo que cambia; `camas` y `amenidades` reemplazan la lista entera. */
export const esquemaEditarTipo = z.strictObject(datosTipo).partial();
export type CuerpoEditarTipo = z.output<typeof esquemaEditarTipo>;

export const esquemaEditarPiso = z.strictObject({ nombre: nombrePiso });
export type CuerpoEditarPiso = z.output<typeof esquemaEditarPiso>;

/**
 * Cuerpo de POST /api/v1/habitaciones: habitaciones iguales de un piso. `piso` con nombre crea el piso; null si
 * la sede no trabaja por pisos.
 */
export const esquemaAgregarHabitaciones = z.strictObject({
  tipoId: id,
  piso: z.strictObject({ pisoId: id, nombre: nombrePiso.optional() }).nullable(),
  habitaciones: z
    .array(z.strictObject({ habitacionId: id, numero }))
    .min(1, { error: 'Agrega al menos una habitación' })
    .max(MAXIMO_LOTE, { error: `Agrega hasta ${MAXIMO_LOTE} habitaciones por vez` }),
});
export type CuerpoAgregarHabitaciones = z.output<typeof esquemaAgregarHabitaciones>;

export const esquemaEditarHabitacion = z
  .strictObject({ numero, tipoId: id, pisoId: id.nullable() })
  .partial();
export type CuerpoEditarHabitacion = z.output<typeof esquemaEditarHabitacion>;

export const esquemaPiso = z
  .object({ pisoId: z.uuid(), nombre: z.string() })
  .meta({ id: 'HabitacionesPiso' });
export type RespuestaPiso = z.output<typeof esquemaPiso>;

export const esquemaTipo = z
  .object({
    tipoId: z.uuid(),
    nombre: z.string(),
    capacidad: z.int(),
    camas: z.object(porClase(z.int().optional())),
    amenidades: z.array(z.enum(AMENIDADES)),
  })
  .meta({ id: 'HabitacionesTipo' });
export type RespuestaTipo = z.output<typeof esquemaTipo>;

export const esquemaHabitacion = z
  .object({
    habitacionId: z.uuid(),
    numero: z.string(),
    tipoId: z.uuid(),
    pisoId: z.uuid().nullable(),
    estado: z.enum(['activa', 'inactiva']),
  })
  .meta({ id: 'HabitacionesHabitacion' });
export type RespuestaHabitacion = z.output<typeof esquemaHabitacion>;

export const esquemaAgregadas = z
  .object({ habitaciones: z.array(esquemaHabitacion) })
  .meta({ id: 'HabitacionesAgregadas' });
export type RespuestaAgregadas = z.output<typeof esquemaAgregadas>;

export const esquemaInventario = z
  .object({
    pisos: z.array(esquemaPiso),
    tipos: z.array(esquemaTipo),
    habitaciones: z.array(esquemaHabitacion),
  })
  .meta({ id: 'HabitacionesInventario' });
export type RespuestaInventario = z.output<typeof esquemaInventario>;
