import { z } from 'zod';
import { MEDIOS } from '../dominio/movimiento';
import { MOTIVOS_PAGO_COMPANIA, MOTIVOS_RETENCION, RETENCIONES } from '../dominio/pago-compania';
import { monto, pesosEnteros } from './esquemas-cartera';

const comun = {
  pagoId: z
    .uuid('Falta el identificador')
    .toLowerCase()
    .describe('Lo genera la app: repetirlo no lo anota dos veces'),
  monto: pesosEnteros('Escribe el valor en pesos, mayor que cero'),
  saldoVisto: pesosEnteros('Falta cuánto debe').describe(
    'Lo que debía en esta sede según la pantalla. Si ya no es eso, no se anota nada',
  ),
};
export const esquemaPagoCompania = z.discriminatedUnion(
  'clase',
  [
    z.strictObject({
      clase: z.literal('pago').describe('Dinero que entregó: entra a la caja de quien lo anota'),
      ...comun,
      medio: z.enum(MEDIOS, 'Elige cómo pagó'),
    }),
    z.strictObject({
      clase: z.literal('retencion').describe('Un impuesto que retuvo: no entra a ninguna caja'),
      ...comun,
      retencion: z.enum(RETENCIONES, 'Elige qué impuesto retuvo'),
    }),
  ],
  'Di si fue un pago o una retención',
);
export type CuerpoPagoCompania = z.output<typeof esquemaPagoCompania>;

const MOTIVOS = [...new Set([...MOTIVOS_PAGO_COMPANIA, ...MOTIVOS_RETENCION])] as const;
export const esquemaAnularPagoCompania = z.strictObject({
  motivo: z
    .enum(MOTIVOS, 'Elige por qué lo anulas')
    .describe('`medio-equivocado` solo si fue un pago; `impuesto-equivocado`, si fue retención'),
});
export type CuerpoAnularPagoCompania = z.output<typeof esquemaAnularPagoCompania>;

export const esquemaSaldoEnSede = z
  .object({ saldoEnSede: monto.describe('Lo que sigue debiendo en esta sede') })
  .meta({ id: 'SaldoEnSede' });
export type RespuestaSaldoEnSede = z.output<typeof esquemaSaldoEnSede>;
