import { z } from 'zod';
import { MAX_CUENTAS, MAX_VERSIONES } from '../dominio/reparto';

/** Los consumos que caben en una cuenta y el hospedaje. */
const MAX_CARGOS = 401;

export const esquemaReparto = z.strictObject({
  versionVista: z
    .int('Vuelve a abrir la cuenta')
    .min(0)
    .max(MAX_VERSIONES)
    .describe('La que tenía la pantalla. Si otra persona repartió después, no se guarda'),
  cargos: z
    .array(
      z.strictObject({
        consumoId: z
          .uuid('Falta el cargo')
          .toLowerCase()
          .nullable()
          .describe('null: el hospedaje, o el cobro por cancelar'),
        porcentajes: z
          .array(z.int().min(0).max(100), 'Escribe cuánto paga cada cuenta')
          .min(1)
          .max(MAX_CUENTAS)
          .describe('Qué porcentaje paga cada cuenta, desde la 1. Suman 100'),
      }),
      'Elige qué paga cada cuenta',
    )
    .min(1, 'Elige qué paga cada cuenta')
    .max(MAX_CARGOS),
});
export type CuerpoReparto = z.output<typeof esquemaReparto>;
