import { z } from 'zod';
import { MAXIMO_CONTRASENA } from '../dominio/contrasena';

export const esquemaPersonasDelDispositivo = z
  .object({
    /** null: este navegador no es un dispositivo compartido; se entra solo con contraseña. */
    compartido: z
      .object({
        dispositivo: z.string(),
        sede: z.string(),
        personas: z.array(z.object({ miembroId: z.uuid(), nombre: z.string() })),
      })
      .nullable(),
  })
  .meta({ id: 'PersonasDelDispositivo' });
export type RespuestaPersonasDelDispositivo = z.output<typeof esquemaPersonasDelDispositivo>;

export const esquemaEntrarConPin = z.strictObject({
  miembroId: z.uuid({ error: 'Elige quién eres' }),
  pin: z.string({ error: 'Escribe tu PIN' }).regex(/^\d{6}$/, { error: 'Escribe tus 6 números' }),
});
export type CuerpoEntrarConPin = z.output<typeof esquemaEntrarConPin>;

export const esquemaMiPin = z
  .object({
    activo: z.boolean(),
    /** false: dueños, administradores y quien usa la app de códigos entran siempre con código. */
    disponible: z.boolean(),
  })
  .meta({ id: 'MiPin' });
export type RespuestaMiPin = z.output<typeof esquemaMiPin>;

/** El dominio valida el PIN; aquí solo la forma. */
export const esquemaDefinirPin = z.strictObject({
  pin: z.string({ error: 'Escribe 6 números' }).max(20, { error: 'Escribe 6 números' }),
  contrasena: z
    .string({ error: 'Escribe tu contraseña' })
    .min(1, { error: 'Escribe tu contraseña' })
    .max(MAXIMO_CONTRASENA * 4, { error: `Usa como máximo ${MAXIMO_CONTRASENA} caracteres` }),
});
export type CuerpoDefinirPin = z.output<typeof esquemaDefinirPin>;
