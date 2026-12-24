import { z } from 'zod';
import type { Plan } from '../dominio/tarifario';
import { aPlan, esquemaPlan } from './esquemas-planes';

/** Cuerpo de PUT /api/v1/convenios/{companiaId}. */
export const esquemaCambiarConvenio = z.strictObject({
  planId: z
    .uuid({ error: 'Elige la tarifa' })
    .toLowerCase()
    .nullable()
    .describe('Un plan de convenio activo de la sede; null, sin convenio'),
});
export type CuerpoCambiarConvenio = z.output<typeof esquemaCambiarConvenio>;

export const esquemaConvenio = z
  .object({ plan: esquemaPlan.nullable().describe('null: se le cobra como a todos') })
  .meta({ id: 'Convenio' });
export type RespuestaConvenio = z.output<typeof esquemaConvenio>;

export const aConvenio = (plan: Plan | null): RespuestaConvenio => ({ plan: plan && aPlan(plan) });
