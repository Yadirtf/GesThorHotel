import { z } from 'zod';

/** Esquemas del contrato: el cliente HTTP exige que coincidan exactamente con los tipos generados. */
const esquemaPrecio = z.object({
  tipoId: z.string(),
  precio: z.string(),
  porPersonas: z
    .object({
      una: z.string().nullable(),
      adicional: z.object({ incluidas: z.number(), precio: z.string() }).nullable(),
    })
    .nullable(),
});

export const esquemaBase = z.object({ base: z.array(esquemaPrecio) });

export const esquemaTemporada = z.object({
  temporadaId: z.string(),
  nombre: z.string(),
  desde: z.string(),
  hasta: z.string(),
  estanciaMinima: z.number().nullable(),
  precios: z.array(esquemaPrecio),
});

export const esquemaPlan = z.object({
  planId: z.string(),
  nombre: z.string(),
  suplemento: z.string().nullable(),
  descuento: z.number().nullable(),
  noReembolsable: z.boolean(),
  convenio: z.boolean(),
});

export const esquemaConvenio = z.object({ plan: esquemaPlan.nullable() });

export const esquemaTarifas = z.object({
  hoy: z.string(),
  base: z.array(esquemaPrecio),
  temporadas: z.array(esquemaTemporada),
  planes: z.array(esquemaPlan),
});

export type PrecioApi = z.infer<typeof esquemaPrecio>;
export type PlanApi = z.infer<typeof esquemaPlan>;
export type TemporadaApi = z.infer<typeof esquemaTemporada>;
