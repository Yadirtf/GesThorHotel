import { z } from 'zod';

const contrasena = z
  .string({ error: 'Escribe tu contraseña' })
  .min(1, { error: 'Escribe tu contraseña' })
  .max(128, { error: 'Escribe tu contraseña' });

/** Contraseña y el código de la app o uno de recuperación, nunca los dos (#176). */
export const esquemaReautenticacion = z
  .strictObject({
    contrasena,
    codigo: z
      .string({ error: 'Escribe el código de 6 cifras de tu app' })
      .min(1, { error: 'Escribe el código de 6 cifras de tu app' })
      .max(20, { error: 'Escribe el código de 6 cifras de tu app' })
      .optional(),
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

export type CuerpoReautenticacion = z.output<typeof esquemaReautenticacion>;

/** El primer código de la app del celular nuevo. */
export const esquemaConfirmarCambio = z.strictObject({
  desafio: z
    .string({ error: 'Confirma de nuevo que eres tú' })
    .regex(/^[\w-]{43}$/, { error: 'Confirma de nuevo que eres tú' }),
  codigo: z
    .string({ error: 'Escribe el código de 6 cifras de la app' })
    .min(1, { error: 'Escribe el código de 6 cifras de la app' })
    .max(20, { error: 'Escribe el código de 6 cifras de la app' }),
});

export type CuerpoConfirmarCambio = z.output<typeof esquemaConfirmarCambio>;

export const esquemaEstadoSegundoFactor = z
  .object({
    activa: z.boolean(),
    activadaEn: z.iso.datetime().nullable(),
    codigosRestantes: z.number().int(),
    exigida: z.boolean(),
  })
  .meta({ id: 'EstadoSegundoFactor' });

export type RespuestaEstadoSegundoFactor = z.output<typeof esquemaEstadoSegundoFactor>;

export const esquemaCodigosNuevos = z
  .object({ codigosRecuperacion: z.array(z.string()) })
  .meta({ id: 'CodigosRecuperacionNuevos' });

export const esquemaCambioIniciado = z
  .object({
    desafio: z.string(),
    venceEn: z.iso.datetime(),
    secreto: z.string(),
    uri: z.string(),
  })
  .meta({ id: 'CambioCelularIniciado' });

/** Del cuerpo validado a lo que entiende el caso de uso. */
export const credencialesDe = (c: CuerpoReautenticacion) => ({
  contrasena: c.contrasena,
  codigo:
    c.codigoRecuperacion !== undefined
      ? ({ tipo: 'recuperacion', codigo: c.codigoRecuperacion } as const)
      : ({ tipo: 'app', codigo: c.codigo ?? '' } as const),
});
