import { z } from 'zod';
import { LARGO_MAXIMO_TOKEN } from '../../../compartido/aplicacion/puertos/verificador-humano';
import { MAXIMO_CONTRASENA } from '../dominio/contrasena';

/** Cuerpo de POST /api/v1/sesion. Solo forma y tamaños: el correo inválido da el mismo error que uno ajeno. */
export const esquemaInicioSesion = z.strictObject({
  correo: z.string({ error: 'Escribe tu correo' }).max(320, { error: 'Escribe tu correo' }),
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

export const esquemaPerfil = z
  .object({ nombre: z.string(), correo: z.string(), empresaId: z.uuid() })
  .meta({ id: 'PerfilSesion' });

export type RespuestaPerfil = z.output<typeof esquemaPerfil>;
