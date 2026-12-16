import { z } from 'zod';

/** Esquemas del contrato: el cliente HTTP exige que coincidan exactamente con los tipos generados. */
export const esquemaSede = z.object({
  sedeId: z.string(),
  nombre: z.string(),
  municipio: z.object({ codigo: z.string(), nombre: z.string() }).nullable(),
  rnt: z.string().nullable(),
  estado: z.enum(['activa', 'inactiva']),
});

export const esquemaSedes = z.object({ sedes: z.array(esquemaSede) });

export const esquemaSinCuerpo = z.undefined();
