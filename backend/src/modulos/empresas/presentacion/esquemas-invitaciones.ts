import { z } from 'zod';
import { LARGO_NOMBRE, leerNombrePersona } from '../../../compartido/dominio/nombre-persona';
import { ROLES_SEDE } from '../../../compartido/dominio/permisos';
import { MAXIMO_ROLES } from '../dominio/equipo';

const asignacion = z.strictObject({
  sedeId: z.uuid({ error: 'Sede inválida' }),
  rol: z.enum(ROLES_SEDE, { error: 'Rol inválido' }),
});

const NOMBRE_INVALIDO =
  'Escribe el nombre de la persona (de 2 a 120 caracteres, sin símbolos invisibles)';

/** Cuerpo de POST /api/v1/equipo/invitaciones: a quién y con qué roles. Sin correo: el enlace se comparte. */
export const esquemaInvitar = z.strictObject({
  nombre: z
    .string({ error: 'Escribe el nombre de la persona' })
    .trim()
    .min(LARGO_NOMBRE.minimo, { error: NOMBRE_INVALIDO })
    .max(LARGO_NOMBRE.maximo, { error: NOMBRE_INVALIDO })
    .refine((nombre) => leerNombrePersona(nombre) !== null, { error: NOMBRE_INVALIDO }),
  roles: z
    .array(asignacion)
    .min(1, { error: 'Elige al menos una sede y el rol que tendrá en ella' })
    .max(MAXIMO_ROLES, { error: `Como máximo ${MAXIMO_ROLES} sedes` }),
});
export type CuerpoInvitar = z.output<typeof esquemaInvitar>;

/** El enlace recién creado. El token solo viaja aquí: la app arma /invitacion#token para compartirlo. */
export const esquemaEnlaceInvitacion = z
  .object({
    invitacionId: z.uuid(),
    usuario: z.string(),
    token: z.string(),
    venceEn: z.iso.datetime(),
  })
  .meta({ id: 'EnlaceInvitacion' });
export type RespuestaEnlace = z.output<typeof esquemaEnlaceInvitacion>;

export const esquemaInvitaciones = z
  .object({
    invitaciones: z.array(
      z.object({
        invitacionId: z.uuid(),
        nombre: z.string(),
        usuario: z.string(),
        roles: z.array(asignacion),
        venceEn: z.iso.datetime(),
        vencida: z.boolean(),
        /** Si nadie genera un enlace nuevo, desde aquí se retira sola y su usuario queda libre (#170). */
        retiraEn: z.iso.datetime(),
      }),
    ),
  })
  .meta({ id: 'InvitacionesPendientes' });
export type RespuestaInvitaciones = z.output<typeof esquemaInvitaciones>;
