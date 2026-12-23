import { Dinero, exito, fallo, type Resultado } from '@gesthor/dominio';
import { z } from 'zod';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import { esquemaErrorApi } from '@/compartido/infraestructura/http/error-api';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ServicioPago } from '../aplicacion/puertos/servicio-pago';
import type { MiPlan } from '../dominio/mi-plan';
import type { ErrorPago, Orden } from '../dominio/orden';

/** Las formas del contrato. El cliente HTTP exige que coincidan exactamente. */
const esquemaSedes = z.array(
  z.object({
    sedeId: z.string().nullable(),
    habitaciones: z.number(),
    modulos: z.array(z.string()),
  }),
);
const esquemaOrden = z.object({
  ordenId: z.string(),
  oferta: z.number(),
  planId: z.string(),
  planNombre: z.string(),
  sedes: esquemaSedes,
  subtotal: z.string(),
  iva: z.string(),
  total: z.string(),
  estado: z.enum(['pendiente', 'pagada', 'anulada']),
  modo: z.enum(['prueba', 'real']).nullable(),
  vigencia: z.object({ desde: z.string(), ultimoDia: z.string() }).nullable(),
  motivoRechazo: z.string().nullable(),
  pago: z
    .object({
      referencia: z.string(),
      estado: z.enum(['creado', 'pendiente', 'rechazado', 'aprobado', 'anulado']),
      venceEn: z.string(),
    })
    .nullable(),
});
const esquemaMiPlan = z.object({
  plan: z
    .object({
      nombre: z.string(),
      estado: z.enum(['vigente', 'vencido']),
      desde: z.string(),
      ultimoDia: z.string(),
      total: z.string(),
      sedes: esquemaSedes,
    })
    .nullable(),
  ordenEnProceso: z.object({ ordenId: z.string() }).nullable(),
  ultimoPago: z
    .object({ ordenId: z.string(), resultado: z.enum(['rechazado', 'devuelto', 'sin-usar']) })
    .nullable(),
});
const esquemaEnlace = z.object({ enlace: z.string(), venceEn: z.string() });

const POR_CODIGO: Readonly<Record<string, ErrorPago>> = {
  'cobro.cerrado': 'cerrado',
  'orden.oferta_cambio': 'precio-cambio',
  'orden.plan_invalido': 'precio-cambio',
  'orden.sedes_distintas': 'sedes-distintas',
  'orden.plan_vigente': 'plan-vigente',
  'orden.no_encontrada': 'no-existe',
  'orden.cerrada': 'ya-cerrada',
  'pago.en_proceso': 'en-proceso',
};

function traducir(error: ErrorHttp): ErrorPago {
  if (error.tipo === 'red' || error.tipo === 'tiempo-agotado') return 'sin-conexion';
  if (error.tipo === 'formato') return 'inesperado';
  if (error.estado === 403) return 'sin-permiso';
  if (error.estado === 429) return 'demasiados';
  const cuerpo = esquemaErrorApi.safeParse(error.cuerpo);
  return (cuerpo.success ? POR_CODIGO[cuerpo.data.codigo ?? ''] : undefined) ?? 'inesperado';
}

function aOrden(
  r: Resultado<z.output<typeof esquemaOrden>, ErrorHttp>,
): Resultado<Orden, ErrorPago> {
  if (!r.ok) return fallo(traducir(r.error));
  const [subtotal, iva, total] = [r.valor.subtotal, r.valor.iva, r.valor.total].map((texto) =>
    Dinero.deTexto(texto),
  );
  if (!subtotal?.ok || !iva?.ok || !total?.ok) return fallo('inesperado');
  return exito({ ...r.valor, subtotal: subtotal.valor, iva: iva.valor, total: total.valor });
}

function aMiPlan(
  r: Resultado<z.output<typeof esquemaMiPlan>, ErrorHttp>,
): Resultado<MiPlan, ErrorPago> {
  if (!r.ok) return fallo(traducir(r.error));
  const { plan } = r.valor;
  if (!plan) return exito({ ...r.valor, plan });
  const total = Dinero.deTexto(plan.total);
  if (!total.ok) return fallo('inesperado');
  return exito({ ...r.valor, plan: { ...plan, total: total.valor } });
}

const PASARELA = 'https://checkout.wompi.co';
type Ventana = Pick<Window, 'open' | 'location' | 'history'>;

export const crearServicioPagoHttp = (cliente: ClienteHttp, ventana: Ventana): ServicioPago => ({
  crear: async ({ sedes, ...pedido }) =>
    aOrden(
      await cliente.enviar(
        '/api/v1/ordenes-plan',
        { ...pedido, sedes: sedes.map((s) => ({ ...s, modulos: [...s.modulos] })) },
        esquemaOrden,
      ),
    ),
  ver: async (ordenId) =>
    aOrden(
      await cliente.obtener('/api/v1/ordenes-plan/{ordenId}', esquemaOrden, {
        parametros: { ordenId },
      }),
    ),
  confirmar: async (ordenId, transaccion) =>
    aOrden(
      await cliente.enviar(
        '/api/v1/ordenes-plan/{ordenId}/confirmacion',
        transaccion === undefined ? {} : { transaccionId: transaccion },
        esquemaOrden,
        { parametros: { ordenId } },
      ),
    ),
  miPlan: async () => aMiPlan(await cliente.obtener('/api/v1/mi-plan', esquemaMiPlan)),
  async irAPagar(ordenId) {
    const r = await cliente.enviar(
      '/api/v1/ordenes-plan/{ordenId}/pagos',
      undefined,
      esquemaEnlace,
      { parametros: { ordenId } },
    );
    if (!r.ok) return fallo(traducir(r.error));
    const enlace = URL.parse(r.valor.enlace);
    // Con dinero de por medio, nunca se sale a otro sitio que no sea la pasarela.
    if (enlace?.origin !== PASARELA) return fallo('inesperado');
    enlace.searchParams.set('redirect-url', `${ventana.location.origin}/pagar/${ordenId}`);
    // Si vuelve atrás sin pagar, la dirección no debe traer la transacción de un intento anterior.
    ventana.history.replaceState(ventana.history.state, '', `/pagar/${ordenId}`);
    ventana.open(enlace.href, '_self');
    return exito(undefined);
  },
});
