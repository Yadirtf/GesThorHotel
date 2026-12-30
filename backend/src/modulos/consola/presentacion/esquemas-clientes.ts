import { z } from 'zod';
import { CLIENTES_POR_PAGINA, type PaginaClientes } from '../aplicacion/listar-clientes';

export const esquemaConsultaClientes = z.strictObject({
  /** El último hotel de la página anterior. */
  cursor: z.uuid().optional(),
});
export type ConsultaClientes = z.output<typeof esquemaConsultaClientes>;

/** Las que caben en un renglón; el resto se cuenta. */
const NOMBRES_DE_SEDE = 3;

export const esquemaClientes = z.object({
  clientes: z
    .array(
      z.object({
        hotelId: z.uuid(),
        razonSocial: z.string(),
        registradoEn: z.iso.datetime(),
        /** Solo las activas. */
        sedes: z.object({
          cuantas: z.int().min(0),
          nombres: z.array(z.string()).max(NOMBRES_DE_SEDE),
        }),
        plan: z
          .object({
            nombre: z.string(),
            estado: z.enum(['vigente', 'vencido']),
            ultimoDia: z.iso.date(),
          })
          .nullable(),
        /** Los opcionales activos, y en cuántas sedes. */
        modulos: z.array(z.object({ modulo: z.string(), sedes: z.int().min(1) })),
      }),
    )
    .max(CLIENTES_POR_PAGINA),
  siguiente: z.uuid().nullable(),
});
export type RespuestaClientes = z.output<typeof esquemaClientes>;

export const aClientes = ({ clientes, siguiente }: PaginaClientes): RespuestaClientes => ({
  clientes: clientes.map(({ hotelId, razonSocial, registradoEn, sedes, plan, modulos }) => ({
    hotelId,
    razonSocial,
    registradoEn: registradoEn.toISOString(),
    sedes: {
      cuantas: sedes.length,
      nombres: sedes.slice(0, NOMBRES_DE_SEDE).map((s) => s.nombre),
    },
    plan,
    modulos: [...modulos],
  })),
  siguiente,
});
