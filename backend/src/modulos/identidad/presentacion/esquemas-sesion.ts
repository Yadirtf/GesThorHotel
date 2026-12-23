import { z } from 'zod';
import { LARGO_MAXIMO_TOKEN } from '../../../compartido/aplicacion/puertos/verificador-humano';
import { MAXIMO_CONTRASENA } from '../dominio/contrasena';

const identificador = z
  .string({ error: 'Escribe tu correo o usuario' })
  .max(320, { error: 'Escribe tu correo o usuario' });

/**
 * Cuerpo de POST /api/v1/sesion. Solo forma y tamaños: el correo o usuario inválido da el mismo error que uno
 * ajeno. `identificador` es el correo o el usuario (#61); `correo` se acepta mientras la app vieja siga abierta.
 */
export const esquemaInicioSesion = z.strictObject({
  identificador: identificador.optional(),
  correo: identificador.optional(),
  contrasena: z
    .string({ error: 'Escribe tu contraseña' })
    .min(1, { error: 'Escribe tu contraseña' })
    .max(MAXIMO_CONTRASENA * 4, { error: `Usa como máximo ${MAXIMO_CONTRASENA} caracteres` }),
  empresaId: z.uuid({ error: 'Empresa inválida' }).optional(),
  /** Token de Turnstile: solo hace falta tras responder 428 sesion.verificacion_requerida (#153). */
  verificacionHumana: z
    .string()
    .max(LARGO_MAXIMO_TOKEN, { error: 'Verificación inválida' })
    .optional(),
});

export type CuerpoInicioSesion = z.output<typeof esquemaInicioSesion>;

/** Respuesta de iniciar y renovar sesión. El refresh nunca va aquí: va en la cookie httpOnly. */
export const esquemaSesionAbierta = z
  .object({ tokenAcceso: z.string(), venceEn: z.iso.datetime() })
  .meta({ id: 'SesionAbierta' });

export type RespuestaSesionAbierta = z.output<typeof esquemaSesionAbierta>;

/**
 * Respuesta de entrar (#62): la sesión, o el desafío del código. 'inscribir-segundo-factor' trae el secreto
 * para conectar la app (QR y texto), que solo se muestra aquí.
 */
export const esquemaRespuestaInicio = z
  .discriminatedUnion('estado', [
    z.object({ estado: z.literal('abierta'), tokenAcceso: z.string(), venceEn: z.iso.datetime() }),
    z.object({
      estado: z.literal('segundo-factor'),
      desafio: z.string(),
      venceEn: z.iso.datetime(),
    }),
    z.object({
      estado: z.literal('inscribir-segundo-factor'),
      desafio: z.string(),
      venceEn: z.iso.datetime(),
      secreto: z.string(),
      uri: z.string(),
    }),
  ])
  .meta({ id: 'RespuestaInicioSesion' });

export type RespuestaInicioSesion = z.output<typeof esquemaRespuestaInicio>;

export const esquemaPerfil = z
  .object({
    nombre: z.string(),
    correo: z.string(),
    empresaId: z.uuid(),
    /** El dispositivo compartido en el que está abierta: la app la cierra tras 15 minutos sin uso (#203). */
    dispositivo: z.string().nullable(),
    /** Entró con PIN: lo demás le pide la contraseña (#66). */
    conPin: z.boolean(),
    /** Administra la plataforma: la app le muestra la consola (#219). */
    operador: z.boolean(),
  })
  .meta({ id: 'PerfilSesion' });

export type RespuestaPerfil = z.output<typeof esquemaPerfil>;
