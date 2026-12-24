import { z } from 'zod';
import { MAXIMO_POR_BLOQUEO } from '../dominio/bloqueo';
import { companiaQueResponde, UNO_SOLO } from './esquema-grupo-de-reserva';
import { fecha } from './esquemas-disponibilidad';

const id = (mensaje: string) => z.uuid(mensaje).toLowerCase();

const habitaciones = z
  .array(
    z.strictObject({
      tipoId: id('Elige la habitación'),
      cuantas: z
        .int('Elige cuántas')
        .min(1, 'Elige al menos una')
        .max(MAXIMO_POR_BLOQUEO, `Hasta ${MAXIMO_POR_BLOQUEO} habitaciones a la vez`),
    }),
    { error: 'Elige al menos una habitación' },
  )
  .min(1, 'Elige al menos una habitación')
  .max(MAXIMO_POR_BLOQUEO, `Hasta ${MAXIMO_POR_BLOQUEO} habitaciones a la vez`)
  .refine((lista) => new Set(lista.map((h) => h.tipoId)).size === lista.length, {
    error: 'Cada tipo va una sola vez',
  })
  .refine((lista) => lista.reduce((t, h) => t + h.cuantas, 0) <= MAXIMO_POR_BLOQUEO, {
    error: `Hasta ${MAXIMO_POR_BLOQUEO} habitaciones a la vez`,
  });

export const esquemaApartar = z
  .strictObject({
    bloqueoId: id('Falta el identificador').describe(
      'Lo genera la app: repetirlo no aparta dos veces',
    ),
    grupoId: id('Falta el identificador').describe('El de un grupo que ya existe, o uno nuevo'),
    responsableId: id('Elige al responsable')
      .nullable()
      .optional()
      .describe('Solo si el grupo es nuevo. null: no autorizó sus datos'),
    companiaId: companiaQueResponde.optional(),
    entrada: fecha,
    salida: fecha,
    hasta: fecha.describe('El último día en que siguen apartadas: entre hoy y la entrada'),
    habitaciones: habitaciones.describe('Cuántas de cada tipo, todas o ninguna'),
  })
  .refine((b) => !b.companiaId || !b.responsableId, UNO_SOLO);
export type CuerpoApartar = z.output<typeof esquemaApartar>;

export const esquemaCambiarPlazo = z.strictObject({
  hasta: fecha,
  hastaVista: fecha.describe('La que tenía en pantalla, para no pisar otro cambio'),
});
export type CuerpoCambiarPlazo = z.output<typeof esquemaCambiarPlazo>;

export const esquemaBloqueo = z.object({
  bloqueoId: z.uuid(),
  entrada: z.iso.date(),
  salida: z.iso.date(),
  hasta: z.iso.date().describe('El último día en que siguen apartadas'),
  habitaciones: z
    .array(z.object({ tipoId: z.uuid(), tipo: z.string(), cuantas: z.int().min(1) }))
    .describe('Las que faltan por confirmar, por nombre del tipo'),
});
