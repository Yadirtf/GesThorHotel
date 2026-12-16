import { z } from 'zod';

/** El desafío que devolvió POST /sesion: 32 bytes en base64url (43 caracteres). */
const desafio = z
  .string({ error: 'Vuelve a entrar con tu contraseña' })
  .regex(/^[\w-]{43}$/, { error: 'Vuelve a entrar con tu contraseña' });

/** Espacios y guiones se permiten (así se copian): el dominio los quita. */
const codigoApp = z
  .string({ error: 'Escribe el código de 6 cifras de tu app' })
  .min(1, { error: 'Escribe el código de 6 cifras de tu app' })
  .max(20, { error: 'Escribe el código de 6 cifras de tu app' });

/** POST /sesion/segundo-factor: el código de la app o uno de recuperación, nunca los dos. */
export const esquemaVerificacion = z
  .strictObject({
    desafio,
    codigo: codigoApp.optional(),
    codigoRecuperacion: z
      .string({ error: 'Escribe uno de tus códigos de recuperación' })
      .min(1, { error: 'Escribe uno de tus códigos de recuperación' })
      .max(40, { error: 'Escribe uno de tus códigos de recuperación' })
      .optional(),
  })
  .refine((c) => (c.codigo === undefined) !== (c.codigoRecuperacion === undefined), {
    error: 'Escribe el código de tu app o uno de recuperación',
    path: ['codigo'],
  });

export type CuerpoVerificacion = z.output<typeof esquemaVerificacion>;

export const esquemaSesionVerificada = z
  .object({
    tokenAcceso: z.string(),
    venceEn: z.iso.datetime(),
    /** Solo al entrar con un código de recuperación: cuántos le quedan. */
    codigosRestantes: z.number().int().nullable(),
  })
  .meta({ id: 'SesionVerificada' });

export type RespuestaSesionVerificada = z.output<typeof esquemaSesionVerificada>;

/** POST /sesion/segundo-factor/activar: el primer código de la app recién conectada. */
export const esquemaActivacion = z.strictObject({ desafio, codigo: codigoApp });

export type CuerpoActivacion = z.output<typeof esquemaActivacion>;

export const esquemaSegundoFactorActivado = z
  .object({
    tokenAcceso: z.string(),
    venceEn: z.iso.datetime(),
    /** Se muestran esta única vez; en la base solo queda su huella. */
    codigosRecuperacion: z.array(z.string()),
  })
  .meta({ id: 'SegundoFactorActivado' });

export type RespuestaSegundoFactorActivado = z.output<typeof esquemaSegundoFactorActivado>;
