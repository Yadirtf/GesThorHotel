import { z } from 'zod';

const monto = z.string().describe('En pesos, con dos decimales');

export const esquemaSinGarantia = z
  .object({
    reservas: z
      .array(
        z.object({
          reservaId: z.uuid(),
          numero: z.int().min(1),
          entrada: z.iso.date(),
          salida: z.iso.date(),
          huesped: z.string().nullable().describe('null: no autorizó sus datos'),
          grupo: z
            .object({
              grupoId: z.uuid(),
              numero: z.int().min(1),
              responsable: z.string().nullable(),
            })
            .nullable()
            .describe('Un pago en cualquiera de sus reservas las quita a todas'),
          total: monto,
        }),
      )
      .describe('Primero la que llega antes'),
    hayMas: z.boolean().describe('Solo vienen las primeras 200'),
  })
  .meta({ id: 'ReservasSinGarantia' });
export type RespuestaSinGarantia = z.output<typeof esquemaSinGarantia>;
