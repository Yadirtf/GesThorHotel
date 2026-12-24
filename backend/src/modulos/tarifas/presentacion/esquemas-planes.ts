import { z } from 'zod';
import { MAYOR_DESCUENTO, type Plan } from '../dominio/tarifario';

/** Solo documentan: los límites los aplica el dominio, con su propio mensaje. */
const SUPLEMENTO = {
  description: 'Pesos que suma cada persona, cada noche, con impuestos; null, no suma',
  example: '20000.00',
};
const DESCUENTO = {
  type: 'integer',
  minimum: 1,
  maximum: MAYOR_DESCUENTO,
  description: 'Porcentaje que descuenta de la noche, antes del suplemento; null, no descuenta',
} as const;
const NO_REEMBOLSABLE = 'Quien cancela paga desde que reserva, sin el plazo gratis de la sede';

const CONVENIO = 'Solo se ofrece a las empresas que lo tienen; no se cambia después';

const ajustes = {
  suplemento: z
    .string({ error: 'Escribe el valor' })
    .max(20, { error: 'Escribe el valor' })
    .meta(SUPLEMENTO)
    .nullable(),
  descuento: z.number({ error: 'Escribe el descuento' }).meta(DESCUENTO).nullable(),
};

/** Cuerpo de POST /api/v1/planes. El id lo genera la app: repetir la petición no crea otro. */
export const esquemaCrearPlan = z.strictObject({
  planId: z.uuid({ error: 'Id inválido' }).toLowerCase(),
  nombre: z
    .string({ error: 'Escribe el nombre del plan' })
    .max(200, { error: 'Escribe el nombre del plan' }),
  ...ajustes,
  noReembolsable: z
    .boolean({ error: 'Elige qué pasa si el huésped cancela' })
    .describe(NO_REEMBOLSABLE),
  convenio: z.boolean({ error: 'Elige a quién se le ofrece' }).default(false).describe(CONVENIO),
});
export type CuerpoCrearPlan = z.output<typeof esquemaCrearPlan>;

/** Solo lo que cambia. El nombre y si es reembolsable no se cambian: se archiva y se crea otro. */
export const esquemaAjustarPlan = z.strictObject(ajustes).partial();
export type CuerpoAjustarPlan = z.output<typeof esquemaAjustarPlan>;

export const esquemaPlan = z
  .object({
    planId: z.uuid(),
    nombre: z.string(),
    suplemento: z.string().meta(SUPLEMENTO).nullable(),
    descuento: z.number().meta(DESCUENTO).nullable(),
    noReembolsable: z.boolean().describe(NO_REEMBOLSABLE),
    convenio: z.boolean().describe(CONVENIO),
  })
  .meta({ id: 'PlanDePrecio' });
export type RespuestaPlan = z.output<typeof esquemaPlan>;

export const aPlan = (p: Plan): RespuestaPlan => ({
  planId: p.planId,
  nombre: p.nombre,
  suplemento: p.suplemento?.aTexto() ?? null,
  descuento: p.descuento,
  noReembolsable: p.noReembolsable,
  convenio: p.convenio,
});
