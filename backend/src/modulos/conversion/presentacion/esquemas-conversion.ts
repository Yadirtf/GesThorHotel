import { z } from 'zod';
import { PASOS, PERIODOS } from '../dominio/pasos';

export const esquemaPaso = z.strictObject({
  paso: z.enum(PASOS, { error: 'Paso desconocido' }),
});
export type CuerpoPaso = z.output<typeof esquemaPaso>;

const ELIGE_PERIODO = 'Elige 7, 30 o 90 días';
export const esquemaPeriodo = z.strictObject({
  // En la dirección todo es texto, también los días.
  dias: z
    .string({ error: ELIGE_PERIODO })
    .regex(/^[1-9]\d?$/, { error: ELIGE_PERIODO })
    .transform(Number)
    .pipe(z.literal(PERIODOS, { error: ELIGE_PERIODO })),
});
export type ConsultaPeriodo = z.output<typeof esquemaPeriodo>;

const veces = z.int().min(0);
export const esquemaConversion = z
  .object({
    'armador-abierto': veces.describe('Vio los precios'),
    'armador-precio': veces.describe('Vio el total de su hotel'),
    'armador-cuenta': veces.describe('Tocó «Crear mi cuenta gratis»'),
    'armador-whatsapp': veces.describe('Envió su plan por WhatsApp'),
    'cuenta-creada': veces.describe('Terminó el registro viniendo de armar su plan'),
  })
  .meta({ id: 'ConversionArmador' });
export type RespuestaConversion = z.output<typeof esquemaConversion>;
