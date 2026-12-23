import { randomBytes, randomUUID } from 'node:crypto';
import { CATALOGO_VIGENTE } from '@gesthor/catalogo';
import { Dinero } from '@gesthor/dominio';
import { contextoDe } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import type { ContextoEmpresa } from '../../src/compartido/dominio/contexto-empresa';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { AbrirPago } from '../../src/modulos/cobros/aplicacion/abrir-pago';
import { AplicarTransaccion } from '../../src/modulos/cobros/aplicacion/aplicar-transaccion';
import { AtenderAviso } from '../../src/modulos/cobros/aplicacion/atender-aviso';
import { ConfirmarPago } from '../../src/modulos/cobros/aplicacion/confirmar-pago';
import { CrearOrden } from '../../src/modulos/cobros/aplicacion/crear-orden';
import { PagosPorReferenciaPg } from '../../src/modulos/cobros/infraestructura/pagos-por-referencia-pg';
import { RepositorioOrdenesPg } from '../../src/modulos/cobros/infraestructura/repositorio-ordenes-pg';
import { VentaDeOferta } from '../../src/modulos/cobros/infraestructura/venta-de-oferta';
import { ConsultarOferta } from '../../src/modulos/oferta';
import { OfertasPg } from '../../src/modulos/oferta/infraestructura/ofertas-pg';
import { pasarelaFalsa } from '../unitarias/cobros/ordenes-en-memoria';
import { ESENCIAL } from '../unitarias/oferta-en-memoria';
import { hotelNuevo, s } from './apoyo-habitaciones';
import { sembrarOferta } from './rls/semillas-cobros';

/** Órdenes y pagos del plan (#75) sobre la base real, con gesthor_app y RLS. */
export const ordenes = new RepositorioOrdenesPg({
  ejecutar: (ctx, t) => ejecutarEnEmpresa(s.app, ctx, t),
});
const venta = new VentaDeOferta(
  new ConsultarOferta(new OfertasPg(s.ejecutores.app)),
  () => CATALOGO_VIGENTE,
);
const { pasarela, transacciones } = pasarelaFalsa();
const reloj = { ahora: () => new Date() };
export const crear = new CrearOrden(ordenes, venta, pasarela);
export const abrir = new AbrirPago(
  ordenes,
  venta,
  pasarela,
  reloj,
  () => `gta-${randomBytes(16).toString('hex')}`,
);
export const alertas: string[] = [];
const reportador = {
  reportarError: (e: unknown) => {
    throw e;
  },
  reportarAlerta: (mensaje: string) => void alertas.push(mensaje),
};
const aplicar = new AplicarTransaccion(ordenes, reportador, reloj);
export const confirmar = new ConfirmarPago(ordenes, pasarela, aplicar, reportador);
export const pagos = new PagosPorReferenciaPg(s.ejecutores.app);
export const atender = new AtenderAviso(pagos, pasarela, aplicar, reportador);

/** Dos hoteles y una oferta publicada, uno por archivo de pruebas. */
export async function prepararCobros() {
  const oferta = await sembrarOferta();
  const nuevo = async () => contextoDe((await hotelNuevo()).centro);
  /** El del último pago: un hotel no abre dos pagos a la vez, así que cada `conPago` estrena uno. */
  const c = { hotel: await nuevo(), otro: await nuevo() };
  const pedido = ({ sedesPermitidas: [centro = '', playa = ''] }: ContextoEmpresa = c.hotel) => ({
    ordenId: randomUUID() as string,
    oferta,
    planId: ESENCIAL.planId,
    sedes: [
      { sedeId: centro, habitaciones: 20, modulos: [] },
      { sedeId: playa, habitaciones: 3, modulos: [] },
    ],
  });
  async function conPago() {
    const hotel = (c.hotel = await nuevo());
    const p = pedido();
    await crear.ejecutar(hotel, p);
    const pago = await abrir.ejecutar(hotel, p.ordenId);
    if (!pago.ok) throw new Error(pago.error.mensaje);
    const orden = await ordenes.leer(hotel, p.ordenId);
    const referencia = orden?.pagos[0]?.referencia ?? '';
    return { ordenId: p.ordenId, referencia, total: Dinero.dePesos(260_610n) };
  }
  return Object.assign(c, { pedido, conPago });
}

export const aprobada = (
  referencia: string,
  total: Dinero,
  estado: 'aprobado' | 'anulado' = 'aprobado',
  id: string = randomUUID(),
) => {
  transacciones.set(id, { id, referencia, estado, monto: total, motivoRechazo: null });
  return id;
};
export const eventos = async (ordenId: string) =>
  (
    await s.admin.pool.query<{ tipo: string; carga: unknown }>(
      `SELECT tipo, carga FROM plataforma.outbox WHERE carga->>'ordenId' = $1`,
      [ordenId],
    )
  ).rows;
