import { z } from 'zod';

/** Rutas de la sesión en el contrato (backend/openapi.json). */
export const RUTAS_SESION = {
  entrar: '/api/v1/sesion',
  segundoFactor: '/api/v1/sesion/segundo-factor',
  activarSegundoFactor: '/api/v1/sesion/segundo-factor/activar',
  renovar: '/api/v1/sesion/renovar',
  cerrar: '/api/v1/sesion/cerrar',
  yo: '/api/v1/sesion/yo',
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
});

/** Cerrar sesión responde 204 sin cuerpo. */
export const esquemaSinCuerpo = z.undefined();
