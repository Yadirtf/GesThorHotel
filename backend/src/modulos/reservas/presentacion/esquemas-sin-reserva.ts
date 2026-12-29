import { z } from 'zod';
import type { HabitacionParaHoy } from '../aplicacion/libres-para-hoy';
import { fecha, personasEscritas } from './esquemas-disponibilidad';
import { esquemaCrearReserva } from './esquemas-reservas';

export const esquemaSinReserva = esquemaCrearReserva.extend({
  llegadaId: z
    .uuid('Falta el identificador')
    .toLowerCase()
    .describe('Lo genera la app, igual que reservaId: repetir el pedido no lo recibe dos veces'),
  habitacionId: z
    .uuid('Elige la habitación')
    .toLowerCase()
    .describe('La que se le entrega: tiene que estar libre y lista'),
});
export type CuerpoSinReserva = z.output<typeof esquemaSinReserva>;

export const esquemaBuscarParaHoy = z.strictObject({
  entrada: fecha,
  salida: fecha,
  personas: personasEscritas,
});
export type ConsultaParaHoy = z.output<typeof esquemaBuscarParaHoy>;

export const habitacionesParaHoy = z
  .array(
    z.object({
      habitacionId: z.uuid(),
      numero: z.string(),
      tipoId: z.uuid(),
      estado: z.enum(['sucia', 'limpia', 'inspeccionada', 'fuera-de-servicio']),
      lista: z.boolean().describe('Está limpia y nadie la usó después: se puede entregar ya'),
      porSalir: z
        .boolean()
        .describe('Quien ya debía salir no tiene check-out: puede seguir adentro'),
    }),
  )
  .describe('Libres todas esas noches y donde caben todos, también las que faltan por limpiar');

export const esquemaHabitacionesParaHoy = z
  .object({
    habitaciones: habitacionesParaHoy,
  })
  .meta({ id: 'HabitacionesParaHoy' });
export type RespuestaHabitacionesParaHoy = z.output<typeof esquemaHabitacionesParaHoy>;

/** Las que ya no están en el inventario no se ofrecen. */
export const enInventario = (
  habitaciones: readonly HabitacionParaHoy[],
): RespuestaHabitacionesParaHoy['habitaciones'] =>
  habitaciones.flatMap(({ estado, ...h }) => (estado ? [{ ...h, estado }] : []));

export const aRespuestaParaHoy = (
  habitaciones: readonly HabitacionParaHoy[],
): RespuestaHabitacionesParaHoy => ({ habitaciones: enInventario(habitaciones) });
