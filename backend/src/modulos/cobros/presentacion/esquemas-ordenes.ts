import { MAXIMO_HABITACIONES, MAXIMO_SEDES } from '@gesthor/catalogo';
import { z } from 'zod';
import type { EnlaceDePago } from '../aplicacion/puertos/pasarela';
import { type Orden, pagoQueManda } from '../dominio/orden';
import type { ModoPago } from '../dominio/pago';
import { ultimoDia } from '../dominio/vigencia';

const id = z.uuid({ error: 'Id inválido' }).toLowerCase();
const VOLVER = 'Vuelve a armar tu plan';
const monto = z.string().meta({ description: 'Pesos, en texto exacto', example: '117810.00' });

const sede = z.strictObject({
  sedeId: id.describe('Una fila por cada sede activa del hotel'),
  habitaciones: z
    .int({ error: VOLVER })
    .min(1, { error: VOLVER })
    .max(MAXIMO_HABITACIONES, { error: VOLVER }),
  modulos: z
    .array(z.string({ error: VOLVER }).max(60, { error: VOLVER }), { error: VOLVER })
    .max(60, { error: VOLVER })
    .describe('Lo que se suma al plan, sin lo que ya trae'),
});

/** Sin precios: los calcula el núcleo, y mandar uno es un error. */
export const esquemaCrearOrden = z.strictObject({
  ordenId: id.describe('Lo crea quien pide: repetirlo devuelve la misma orden'),
  oferta: z
    .int({ error: VOLVER })
    .positive({ error: VOLVER })
    .max(2_147_483_647, { error: VOLVER })
    .describe('Número de la oferta que se vio'),
  planId: id,
  sedes: z
    .array(sede, { error: VOLVER })
    .min(1, { error: VOLVER })
    .max(MAXIMO_SEDES, { error: VOLVER }),
});
export type CuerpoCrearOrden = z.output<typeof esquemaCrearOrden>;

export const esquemaConfirmarPago = z.strictObject({
  transaccionId: z
    .string({ error: 'Transacción inválida' })
    .regex(/^[\w-]{1,64}$/, { error: 'Transacción inválida' })
    .optional()
    .describe('La que devolvió la pasarela. Sin ella se mira la del pago en proceso'),
});
export type CuerpoConfirmarPago = z.output<typeof esquemaConfirmarPago>;

export const esquemaOrdenId = id;

export const esquemaOrden = z
  .object({
    ordenId: z.uuid(),
    oferta: z.int(),
    planId: z.uuid(),
    planNombre: z.string(),
    sedes: z.array(
      z.object({
        sedeId: z.uuid().nullable(),
        habitaciones: z.int(),
        modulos: z.array(z.string()),
      }),
    ),
    subtotal: monto,
    iva: monto,
    total: monto,
    estado: z.enum(['pendiente', 'pagada', 'anulada']),
    modo: z
      .enum(['prueba', 'real'])
      .nullable()
      .describe('El del pago o, si aún no hay, con el que se pagaría. null: el pago está cerrado'),
    vigencia: z
      .object({ desde: z.iso.date(), ultimoDia: z.iso.date() })
      .nullable()
      .describe('Los días que cubre. null si no activó ningún plan'),
    motivoRechazo: z
      .string()
      .nullable()
      .describe('Lo que dijo la pasarela al rechazar el pago. Solo llega al confirmar'),
    pago: z
      .object({
        referencia: z.string(),
        estado: z.enum(['creado', 'pendiente', 'rechazado', 'aprobado', 'anulado']),
        venceEn: z.iso.datetime(),
      })
      .nullable()
      .describe('El aprobado, el que está en proceso o el último. null si nunca se empezó a pagar'),
  })
  .meta({ id: 'OrdenPlan' });
export type RespuestaOrden = z.output<typeof esquemaOrden>;

export const esquemaEnlacePago = z
  .object({
    enlace: z
      .url()
      .describe('Página de la pasarela. Quien la abre agrega a dónde volver (redirect-url)'),
    venceEn: z.iso.datetime(),
  })
  .meta({ id: 'EnlacePago' });
export type RespuestaEnlacePago = z.output<typeof esquemaEnlacePago>;

interface AlResponder {
  /** Con el que se cobra hoy. */
  readonly modo: ModoPago | null;
  readonly motivoRechazo?: string | null;
}

export function aOrden(o: Orden, { modo, motivoRechazo = null }: AlResponder): RespuestaOrden {
  const pago = pagoQueManda(o);
  return {
    ordenId: o.ordenId,
    oferta: o.ofertaNumero,
    planId: o.planId,
    planNombre: o.planNombre,
    sedes: o.sedes.map((s) => ({ ...s, modulos: [...s.modulos] })),
    subtotal: o.subtotal.aTexto(),
    iva: o.iva.aTexto(),
    total: o.total.aTexto(),
    estado: o.estado,
    modo: pago?.modo ?? modo,
    vigencia: o.vigencia && { desde: o.vigencia.desde, ultimoDia: ultimoDia(o.vigencia) },
    motivoRechazo,
    pago: pago
      ? { referencia: pago.referencia, estado: pago.estado, venceEn: pago.venceEn.toISOString() }
      : null,
  };
}

export const aEnlace = ({ enlace, venceEn }: EnlaceDePago): RespuestaEnlacePago => ({
  enlace,
  venceEn: venceEn.toISOString(),
});
