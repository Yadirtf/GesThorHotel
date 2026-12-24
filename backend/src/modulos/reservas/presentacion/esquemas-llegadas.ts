import { z } from 'zod';
import type { PreparacionDeLlegada } from '../aplicacion/preparar-llegada';
import { MOTIVOS_DE_DESHACER } from '../dominio/llegada';
import { aRespuestaReserva, esquemaReserva } from './esquemas-reservas';

const llegadaId = z.uuid('Falta el identificador').toLowerCase();

export const esquemaRegistrarLlegada = z.strictObject({
  llegadaId: llegadaId.describe('Lo genera la app: repetirlo no registra dos veces'),
  huespedId: z
    .uuid('Elige al huésped')
    .toLowerCase()
    .nullable()
    .describe('null: no autorizó sus datos. Repetir el pedido ya con él los agrega'),
  versionVista: z.int().min(1).describe('La que se miraba. Si ya no es esa, no se registra'),
  yaEstaba: z
    .boolean()
    .default(false)
    .describe(
      'Llegó el día en que entraba y no se anotó: no se mira la limpieza. El mismo día no cambia nada',
    ),
});
export type CuerpoRegistrarLlegada = z.output<typeof esquemaRegistrarLlegada>;

export const esquemaDeshacerLlegada = z.strictObject({
  llegadaId: llegadaId.describe('La que se miraba: nunca se deshace otra'),
  motivo: z.enum(MOTIVOS_DE_DESHACER, 'Elige por qué'),
});
export type CuerpoDeshacerLlegada = z.output<typeof esquemaDeshacerLlegada>;

export const esquemaPreparacionLlegada = z
  .object({
    reserva: esquemaReserva,
    version: z.int().min(1).describe('Se manda al registrar, para no pisar otro cambio'),
    huespedId: z
      .uuid()
      .nullable()
      .describe('Quien se aloja o, si no ha llegado, a nombre de quién está'),
    habitacion: z.object({
      habitacionId: z.uuid(),
      numero: z.string(),
      estado: z
        .enum(['sucia', 'limpia', 'inspeccionada', 'fuera-de-servicio'])
        .nullable()
        .describe('Cómo está marcada; null: ya no está en el inventario'),
      lista: z.boolean().describe('Está limpia y nadie la usó después: se puede entregar ya'),
    }),
    otras: z
      .array(z.object({ habitacionId: z.uuid(), numero: z.string(), tipo: z.string() }))
      .describe(
        'Listas y libres esas noches, primero las del tipo vendido. Solo el día de entrada',
      ),
    hayMas: z.boolean().describe('Hay más habitaciones listas que las que vienen'),
  })
  .meta({ id: 'PreparacionDeLlegada' });
export type RespuestaPreparacionLlegada = z.output<typeof esquemaPreparacionLlegada>;

export const aRespuestaPreparacion = (
  p: PreparacionDeLlegada,
  conPin: boolean,
): RespuestaPreparacionLlegada => ({
  reserva: aRespuestaReserva(p.reserva, conPin),
  ...{ version: p.version, huespedId: p.huespedId, hayMas: p.hayMas },
  habitacion: { ...p.habitacion },
  otras: p.otras.map((h) => ({ ...h })),
});
