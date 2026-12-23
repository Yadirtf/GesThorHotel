import { z } from 'zod';

const rolSede = z.enum([
  'administrador',
  'recepcion',
  'ama-de-llaves',
  'camarera',
  'mantenimiento',
  'contador',
]);
const asignacion = z.object({ sedeId: z.string(), rol: rolSede });

/** Esquemas del contrato: el cliente HTTP exige que coincidan exactamente con los tipos generados. */
export const esquemaEquipo = z.object({
  miembros: z.array(
    z.object({
      miembroId: z.string(),
      nombre: z.string(),
      correo: z.string().nullable(),
      esDueno: z.boolean(),
      estado: z.enum(['activo', 'inactivo']),
      roles: z.array(asignacion),
    }),
  ),
});

export const esquemaRoles = z.object({ roles: z.array(asignacion) });

export const esquemaPendientes = z.object({
  invitaciones: z.array(
    z.object({
      invitacionId: z.string(),
      nombre: z.string(),
      usuario: z.string(),
      roles: z.array(asignacion),
      venceEn: z.string(),
      vencida: z.boolean(),
      retiraEn: z.string(),
    }),
  ),
});

export const esquemaEnlace = z.object({
  invitacionId: z.string(),
  usuario: z.string(),
  token: z.string(),
  venceEn: z.string(),
});

export const esquemaSinCuerpo = z.undefined();
