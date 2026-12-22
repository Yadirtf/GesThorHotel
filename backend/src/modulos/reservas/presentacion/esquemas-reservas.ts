import { z } from 'zod';
import type { VistaReserva } from '../aplicacion/vista-reserva';
import { fecha, monto, personas } from './esquemas-disponibilidad';

export const esquemaCrearReserva = z.strictObject({
  reservaId: z
    .uuid('Falta el identificador')
    .toLowerCase()
    .describe('Lo genera la app: repetirlo no vende dos veces'),
  tipoId: z.uuid('Elige la habitación').toLowerCase(),
  entrada: fecha,
  salida: fecha,
  personas,
  huespedId: z
    .uuid('Elige al huésped')
    .toLowerCase()
    .nullable()
    .describe('null: se reserva sin sus datos'),
  totalVisto: monto.describe('El que se le dijo a quien llama. Si ya no es ese, no se reserva'),
});
export type CuerpoCrearReserva = z.output<typeof esquemaCrearReserva>;

export const esquemaReserva = z
  .object({
    reservaId: z.uuid(),
    numero: z.int().min(1).describe('El que se dicta por teléfono'),
    entrada: z.iso.date(),
    salida: z.iso.date(),
    personas,
    tipo: z.string(),
    huesped: z
      .string()
      .nullable()
      .describe('null: no autorizó sus datos, o retiró el permiso y ya se fue'),
    total: monto,
  })
  .meta({ id: 'Reserva' });
export type RespuestaReserva = z.output<typeof esquemaReserva>;

export const esquemaPaginaReservas = z.strictObject({
  cursor: z.string().max(64, 'Recarga la página').optional(),
});
export type ConsultaPaginaReservas = z.output<typeof esquemaPaginaReservas>;

export const esquemaReservas = z
  .object({ reservas: z.array(esquemaReserva), siguiente: z.string().nullable() })
  .meta({ id: 'Reservas' });
export type RespuestaReservas = z.output<typeof esquemaReservas>;

export const aRespuestaReserva = (v: VistaReserva): RespuestaReserva => ({
  reservaId: v.reservaId,
  numero: v.numero,
  entrada: v.entrada,
  salida: v.salida,
  personas: v.personas,
  tipo: v.tipo,
  huesped: v.huesped,
  total: v.total.aTexto(),
});
