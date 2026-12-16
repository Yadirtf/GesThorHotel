import { z } from 'zod';

/** EstadoSegundoFactor del contrato. */
export const esquemaEstado = z.object({
  activa: z.boolean(),
  activadaEn: z.string().nullable(),
  codigosRestantes: z.number(),
  exigida: z.boolean(),
});

/** CodigosRecuperacionNuevos del contrato. */
export const esquemaCodigosNuevos = z.object({ codigosRecuperacion: z.array(z.string()) });

/** CambioCelularIniciado del contrato. */
export const esquemaCambioIniciado = z.object({
  desafio: z.string(),
  venceEn: z.string(),
  secreto: z.string(),
  uri: z.string(),
});

/** Confirmar el cambio y restablecer responden 204 sin cuerpo. */
export const esquemaSinCuerpo = z.undefined();
