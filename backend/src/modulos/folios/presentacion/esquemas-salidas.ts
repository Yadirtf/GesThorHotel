import { z } from 'zod';
import { MOTIVOS_DE_REABRIR } from '../dominio/salida';

const salidaId = z.uuid('Falta el identificador').toLowerCase();

export const esquemaSalida = z.strictObject({
  salidaId: salidaId.describe('Lo genera la app: repetirlo no registra dos veces'),
});
export type CuerpoSalida = z.output<typeof esquemaSalida>;

export const esquemaDeshacerSalida = z.strictObject({
  salidaId: salidaId.describe('La que se miraba: nunca se deshace otra'),
  motivo: z.enum(MOTIVOS_DE_REABRIR, 'Elige por qué'),
});
export type CuerpoDeshacerSalida = z.output<typeof esquemaDeshacerSalida>;
