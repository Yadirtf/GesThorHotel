import { z } from 'zod';
import { leerMotivo, MAXIMO_MOTIVO, MINIMO_MOTIVO } from '../dominio/motivo-soporte';

const MOTIVO = `Escribe el motivo en una línea, de ${MINIMO_MOTIVO} a ${MAXIMO_MOTIVO} letras`;

const contrasena = z
  .string({ error: 'Escribe tu contraseña' })
  .min(1, { error: 'Escribe tu contraseña' })
  .max(128, { error: 'Escribe tu contraseña' });

/** Contraseña y el código de la app o uno de recuperación, nunca los dos (#176). */
const reautenticacion = {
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
};

const UN_CODIGO = {
  error: 'Escribe el código de tu app o uno de recuperación',
  path: ['codigo'],
};
const conUnCodigo = (c: { codigo?: unknown; codigoRecuperacion?: unknown }): boolean =>
  (c.codigo === undefined) !== (c.codigoRecuperacion === undefined);

export const esquemaReautenticacion = z
  .strictObject(reautenticacion)
  .refine(conUnCodigo, UN_CODIGO);

/** Entrar a mirar un hotel para dar soporte (#118): cada vez, contraseña y código. */
export const esquemaEntrarSoporte = z
  .strictObject({
    hotelId: z.uuid({ error: 'Hotel inválido' }).toLowerCase(),
    motivo: z
      .string({ error: MOTIVO })
      .max(MAXIMO_MOTIVO * 2, { error: MOTIVO })
      .refine((texto) => leerMotivo(texto) !== null, { error: MOTIVO }),
    ...reautenticacion,
  })
  .refine(conUnCodigo, UN_CODIGO);
export type CuerpoEntrarSoporte = z.output<typeof esquemaEntrarSoporte>;

export const esquemaVisitaSoporte = z
  .object({
    accesoId: z.uuid().describe('Para salir de este y no de otro'),
    tokenAcceso: z.string(),
    venceEn: z.iso.datetime(),
    hotel: z.string(),
  })
  .meta({ id: 'VisitaSoporte' });
export type RespuestaVisitaSoporte = z.output<typeof esquemaVisitaSoporte>;

/** null: el que esté abierto, como al recargar la app, que ya no sabe cuál era. */
export const esquemaSalirSoporte = z.strictObject({
  accesoId: z.uuid({ error: 'Acceso inválido' }).toLowerCase().nullable(),
});
export type CuerpoSalirSoporte = z.output<typeof esquemaSalirSoporte>;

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
