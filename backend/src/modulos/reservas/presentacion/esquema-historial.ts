import { z } from 'zod';
import type { VistaReservaPasada } from '../aplicacion/historial-de-huesped';
import { MOTIVOS } from '../dominio/cancelacion';
import { monto } from './esquemas-disponibilidad';

export const esquemaHistorial = z
  .object({
    reservas: z.array(
      z
        .object({
          reservaId: z.uuid(),
          sedeId: z.uuid(),
          sede: z.string(),
          numero: z.int().min(1).describe('Se repite entre sedes'),
          entrada: z.iso.date(),
          salida: z.iso.date(),
          tipo: z.string(),
          total: monto,
          cancelacion: z
            .object({ motivo: z.enum(MOTIVOS), penalidad: monto })
            .nullable()
            .describe('null: no se canceló'),
        })
        .meta({ id: 'ReservaDeHuesped' }),
    ),
    hayMas: z.boolean(),
  })
  .meta({ id: 'ReservasDeHuesped' });
export type RespuestaHistorial = z.output<typeof esquemaHistorial>;

export const aRespuestaHistorial = (historial: {
  readonly reservas: readonly VistaReservaPasada[];
  readonly hayMas: boolean;
}): RespuestaHistorial => ({
  reservas: historial.reservas.map(({ total, cancelacion, ...reserva }) => ({
    ...reserva,
    total: total.aTexto(),
    cancelacion: cancelacion && {
      motivo: cancelacion.motivo,
      penalidad: cancelacion.penalidad.aTexto(),
    },
  })),
  hayMas: historial.hayMas,
});
