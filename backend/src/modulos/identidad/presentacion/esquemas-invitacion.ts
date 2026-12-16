import { z } from 'zod';
import { LARGO_MAXIMO_TOKEN } from '../../../compartido/aplicacion/puertos/verificador-humano';
import { MAXIMO_CONTRASENA } from '../dominio/contrasena';

/** El token del enlace viaja en el cuerpo, nunca en la URL de la API: así no queda en registros ni proxies. */
const token = z.string({ error: 'Enlace inválido' }).max(64, { error: 'Enlace inválido' });
const contrasena = z
  .string({ error: 'Escribe tu contraseña' })
  .min(1, { error: 'Escribe tu contraseña' })
  .max(MAXIMO_CONTRASENA * 4, { error: `Usa como máximo ${MAXIMO_CONTRASENA} caracteres` });

export const esquemaConsultarInvitacion = z.strictObject({ token });
export type CuerpoConsultarInvitacion = z.output<typeof esquemaConsultarInvitacion>;

/** Cuenta nueva (elige su contraseña; entra con el usuario que le dio el hotel) o una que ya tiene. */
export const esquemaAceptarInvitacion = z.discriminatedUnion('tipo', [
  z.strictObject({
    tipo: z.literal('nueva'),
    token,
    nombre: z.string({ error: 'Escribe tu nombre' }).max(200, { error: 'Escribe tu nombre' }),
    contrasena,
  }),
  z.strictObject({
    tipo: z.literal('existente'),
    token,
    identificador: z
      .string({ error: 'Escribe tu correo o usuario' })
      .max(320, { error: 'Escribe tu correo o usuario' }),
    contrasena,
    verificacionHumana: z.string().max(LARGO_MAXIMO_TOKEN).optional(),
  }),
]);
export type CuerpoAceptarInvitacion = z.output<typeof esquemaAceptarInvitacion>;

export const esquemaVistaInvitacion = z
  .object({
    empresa: z.string(),
    nombre: z.string(),
    usuario: z.string(),
    venceEn: z.iso.datetime(),
    roles: z.array(z.object({ sede: z.string(), rol: z.string() })),
  })
  .meta({ id: 'VistaInvitacion' });
export type RespuestaVistaInvitacion = z.output<typeof esquemaVistaInvitacion>;

export const esquemaInvitacionAceptada = z
  .object({ usuario: z.string().nullable() })
  .meta({ id: 'InvitacionAceptada' });
export type RespuestaInvitacionAceptada = z.output<typeof esquemaInvitacionAceptada>;
