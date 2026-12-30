import { z } from 'zod';
import { CAMBIOS_EN_LA_FICHA, type Ficha } from '../aplicacion/ver-ficha';
import { aHotel, esquemaHotel } from './esquemas-cortesias';
import { CLIENTES_POR_PAGINA, type PaginaClientes } from '../aplicacion/listar-clientes';

export const esquemaConsultaClientes = z.strictObject({
  /** El último hotel de la página anterior. */
  cursor: z.uuid().optional(),
});
export type ConsultaClientes = z.output<typeof esquemaConsultaClientes>;

/** Las que caben en un renglón; el resto se cuenta. */
const NOMBRES_DE_SEDE = 3;

const esquemaPlan = z.object({
  nombre: z.string(),
  estado: z.enum(['vigente', 'vencido']),
  ultimoDia: z.iso.date(),
});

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
        plan: esquemaPlan.nullable(),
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

export const esquemaFicha = esquemaHotel.extend({
  registradoEn: z.iso.datetime(),
  /** null: nunca ha pagado uno. */
  plan: esquemaPlan.nullable(),
  /** Lo último que se dio o se retiró en sus sedes activas, primero lo más nuevo. */
  historial: z
    .array(
      z.object({
        sedeId: z.uuid(),
        modulo: z.string(),
        tipo: z.enum(['otorgar', 'revocar']),
        origen: z.enum(['suscripcion', 'prueba', 'regalo']),
        venceEn: z.iso.datetime().nullable(),
        /** null: lo encendió un pago. */
        motivo: z.string().nullable(),
        registradoEn: z.iso.datetime(),
      }),
    )
    .max(CAMBIOS_EN_LA_FICHA),
});
export type RespuestaFicha = z.output<typeof esquemaFicha>;

export const aFicha = (ficha: Ficha): RespuestaFicha => ({
  ...aHotel(ficha),
  registradoEn: ficha.registradoEn.toISOString(),
  plan: ficha.plan,
  historial: ficha.historial.map(({ venceEn, registradoEn, ...cambio }) => ({
    ...cambio,
    venceEn: venceEn?.toISOString() ?? null,
    registradoEn: registradoEn.toISOString(),
  })),
});
