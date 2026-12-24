import { z } from 'zod';

/** Esquemas del contrato: el cliente HTTP exige que coincidan exactamente con los tipos generados. */
export const esquemaCompania = z.object({
  companiaId: z.string(),
  nit: z.string(),
  razonSocial: z.string(),
  correo: z.string().nullable(),
  telefono: z.string().nullable(),
  credito: z.object({ plazoDias: z.number(), cupo: z.string().nullable() }).nullable(),
  archivada: z.boolean(),
  version: z.number(),
});

export const esquemaCompanias = z.object({
  companias: z.array(esquemaCompania),
  hayMas: z.boolean(),
  hayArchivadas: z.boolean(),
});

export const esquemaOpciones = z.object({
  companias: z.array(
    z.object({ companiaId: z.string(), nit: z.string(), razonSocial: z.string() }),
  ),
  hayMas: z.boolean(),
});

export const esquemaSinCuerpo = z.undefined();
