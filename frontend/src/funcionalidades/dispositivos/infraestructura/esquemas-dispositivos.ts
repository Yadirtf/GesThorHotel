import { z } from 'zod';

/** Esquemas del contrato: el cliente HTTP exige que coincidan exactamente con los tipos generados. */
export const esquemaDispositivos = z.object({
  dispositivos: z.array(
    z.object({
      id: z.string(),
      nombre: z.string(),
      creadoEn: z.string(),
      venceEn: z.string(),
      esEste: z.boolean(),
    }),
  ),
});

export const esquemaInscrito = z.object({ id: z.string(), venceEn: z.string() });
export const esquemaSinCuerpo = z.undefined();
