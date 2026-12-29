import { z } from 'zod';
import { leerFecha } from '@gesthor/dominio';
import { MOTIVOS_DE_REABRIR } from '../dominio/salida';

const salidaId = z.uuid('Falta el identificador').toLowerCase();

export const esquemaSalida = z.strictObject({
  salidaId: salidaId.describe('Lo genera la app: repetirlo no registra dos veces'),
});
export type CuerpoSalida = z.output<typeof esquemaSalida>;

export const esquemaSalirAntes = z.strictObject({
  salida: z
    .string('Falta la fecha')
    .max(10, 'Falta la fecha')
    .transform((escrita, ctx) => {
      const leida = leerFecha(escrita);
      if (leida) return leida;
      ctx.addIssue({ code: 'custom', message: 'Falta la fecha' });
      return z.NEVER;
    })
    .describe('`siSeVaHoy` de la cuenta que se miraba. Si ya no es esa, no se quita nada'),
  versionVista: z
    .int('Falta la versión')
    .min(1, 'Falta la versión')
    .describe('`version` de la cuenta que se miraba'),
  totalVisto: z
    .string('Falta el total')
    .regex(/^\d{1,16}\.\d{2}$/, 'Falta el total')
    .describe('Lo que valdría el hospedaje, como se le dijo al huésped'),
});
export type CuerpoSalirAntes = z.output<typeof esquemaSalirAntes>;

export const esquemaDeshacerSalida = z.strictObject({
  salidaId: salidaId.describe('La que se miraba: nunca se deshace otra'),
  motivo: z.enum(MOTIVOS_DE_REABRIR, 'Elige por qué'),
});
export type CuerpoDeshacerSalida = z.output<typeof esquemaDeshacerSalida>;
