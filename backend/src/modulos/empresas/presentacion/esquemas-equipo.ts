import { z } from 'zod';
import { PERMISOS, ROLES_SEDE } from '../../../compartido/dominio/permisos';
import { MAXIMO_ROLES } from '../dominio/equipo';

const asignacion = z.strictObject({
  sedeId: z.uuid({ error: 'Sede inválida' }),
  rol: z.enum(ROLES_SEDE, { error: 'Rol inválido' }),
});

/** Cuerpo de PUT /api/v1/equipo/{miembroId}/roles: el conjunto completo de roles por sede. */
export const esquemaCambiarRoles = z.strictObject({
  roles: z.array(asignacion).max(MAXIMO_ROLES, { error: `Como máximo ${MAXIMO_ROLES} sedes` }),
});
export type CuerpoCambiarRoles = z.output<typeof esquemaCambiarRoles>;

/** Cuerpo de PUT /api/v1/equipo/{miembroId}/dueno. */
export const esquemaCambiarDueno = z.strictObject({
  esDueno: z.boolean({ error: 'Indica si es dueño' }),
});
export type CuerpoCambiarDueno = z.output<typeof esquemaCambiarDueno>;

const rolEfectivo = z.enum([...ROLES_SEDE, 'dueno', 'soporte']);

export const esquemaMiembro = z
  .object({
    miembroId: z.uuid(),
    nombre: z.string(),
    correo: z.string().nullable(),
    esDueno: z.boolean(),
    estado: z.enum(['activo', 'inactivo']),
    roles: z.array(z.object({ sedeId: z.uuid(), rol: z.enum(ROLES_SEDE) })),
  })
  .meta({ id: 'MiembroEquipo' });

export const esquemaEquipo = z.object({ miembros: z.array(esquemaMiembro) }).meta({ id: 'Equipo' });
export type RespuestaEquipo = z.output<typeof esquemaEquipo>;

export const esquemaRoles = z
  .object({ roles: z.array(z.object({ sedeId: z.uuid(), rol: z.enum(ROLES_SEDE) })) })
  .meta({ id: 'RolesMiembro' });
export type RespuestaRoles = z.output<typeof esquemaRoles>;

/** Las sedes a las que entra quien pide, con su rol y sus permisos en cada una (para el menú y el selector). */
export const esquemaMiAcceso = z
  .object({
    miembroId: z.uuid().nullable(),
    esDueno: z.boolean(),
    sedes: z.array(
      z.object({
        sedeId: z.uuid(),
        nombre: z.string(),
        rol: rolEfectivo,
        permisos: z.array(z.enum(PERMISOS)),
        // Solo los opcionales que su rol puede usar; uno que falta no está contratado en esa sede (#68).
        modulos: z.array(
          z.object({ codigo: z.string().max(50), estado: z.enum(['activo', 'solo-lectura']) }),
        ),
      }),
    ),
  })
  .meta({ id: 'MiAcceso' });
export type RespuestaMiAcceso = z.output<typeof esquemaMiAcceso>;
