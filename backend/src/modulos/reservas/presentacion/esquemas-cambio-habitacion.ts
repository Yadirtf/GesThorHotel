import { z } from 'zod';
import type { PreparacionDeCambio } from '../aplicacion/preparar-cambio-habitacion';
import { MOTIVOS_DE_CAMBIO } from '../dominio/cambio-habitacion';
import { aRespuestaReserva, esquemaReserva } from './esquemas-reservas';
import { enInventario, habitacionesParaHoy } from './esquemas-sin-reserva';

export const esquemaCambiarHabitacion = z.strictObject({
  habitacionId: z.uuid('Elige la habitación').toLowerCase().describe('A la que pasa, desde hoy'),
  versionVista: z
    .int('Recarga la reserva')
    .min(1, 'Recarga la reserva')
    .max(2_147_483_647, 'Recarga la reserva')
    .describe('La que se miraba. Si alguien la cambió entretanto, no se cambia nada'),
  motivo: z.enum(MOTIVOS_DE_CAMBIO, 'Elige por qué cambia').describe('Queda en la actividad'),
});
export type CuerpoCambiarHabitacion = z.output<typeof esquemaCambiarHabitacion>;

export const esquemaPreparacionCambio = z
  .object({
    reserva: esquemaReserva,
    version: z.int().min(1).describe('Se manda al cambiarla, para no pisar otro cambio'),
    habitacion: z
      .object({ habitacionId: z.uuid(), numero: z.string(), tipoId: z.uuid() })
      .describe('Donde está ahora'),
    libres: habitacionesParaHoy,
    tipos: z.array(z.object({ tipoId: z.uuid(), nombre: z.string() })),
  })
  .meta({ id: 'PreparacionDeCambioDeHabitacion' });
export type RespuestaPreparacionCambio = z.output<typeof esquemaPreparacionCambio>;

export const aRespuestaPreparacionCambio = (
  { reserva, version, habitacion, libres, tipos }: PreparacionDeCambio,
  conPin: boolean,
): RespuestaPreparacionCambio => ({
  reserva: aRespuestaReserva(reserva, conPin),
  ...{ version, habitacion, libres: enInventario(libres) },
  tipos: tipos.map(({ tipoId, nombre }) => ({ tipoId, nombre })),
});
