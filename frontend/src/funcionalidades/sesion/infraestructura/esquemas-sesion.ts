import { z } from 'zod';

/** Rutas de la sesión en el contrato (backend/openapi.json). */
export const RUTAS_SESION = {
  entrar: '/api/v1/sesion',
  segundoFactor: '/api/v1/sesion/segundo-factor',
  activarSegundoFactor: '/api/v1/sesion/segundo-factor/activar',
  renovar: '/api/v1/sesion/renovar',
  confirmar: '/api/v1/sesion/confirmar',
  cerrar: '/api/v1/sesion/cerrar',
  yo: '/api/v1/sesion/yo',
  pin: '/api/v1/sesion/pin',
  personas: '/api/v1/sesion/pin/personas',
} as const;

/** SesionAbierta del contrato. El cliente HTTP exige que coincida exactamente. */
export const esquemaSesionAbierta = z.object({ tokenAcceso: z.string(), venceEn: z.string() });

/** RespuestaInicioSesion del contrato: la sesión o el paso del código (#62). */
export const esquemaRespuestaInicio = z.discriminatedUnion('estado', [
  z.object({ estado: z.literal('abierta'), tokenAcceso: z.string(), venceEn: z.string() }),
  z.object({ estado: z.literal('segundo-factor'), desafio: z.string(), venceEn: z.string() }),
  z.object({
    estado: z.literal('inscribir-segundo-factor'),
    desafio: z.string(),
    venceEn: z.string(),
    secreto: z.string(),
    uri: z.string(),
  }),
]);

/** SesionVerificada del contrato. */
export const esquemaSesionVerificada = z.object({
  tokenAcceso: z.string(),
  venceEn: z.string(),
  codigosRestantes: z.number().nullable(),
});

/** SegundoFactorActivado del contrato. */
export const esquemaSegundoFactorActivado = z.object({
  tokenAcceso: z.string(),
  venceEn: z.string(),
  codigosRecuperacion: z.array(z.string()),
});

/** PerfilSesion del contrato. */
export const esquemaPerfil = z.object({
  nombre: z.string(),
  correo: z.string(),
  empresaId: z.string(),
  dispositivo: z.string().nullable(),
  conPin: z.boolean(),
  operador: z.boolean(),
});

/** PersonasDelDispositivo del contrato. */
export const esquemaPersonas = z.object({
  compartido: z
    .object({
      dispositivo: z.string(),
      sede: z.string(),
      personas: z.array(z.object({ miembroId: z.string(), nombre: z.string() })),
    })
    .nullable(),
});

/** Cerrar sesión responde 204 sin cuerpo. */
export const esquemaSinCuerpo = z.undefined();
