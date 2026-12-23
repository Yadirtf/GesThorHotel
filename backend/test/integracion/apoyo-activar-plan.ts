/** Del pago real a los módulos encendidos (#82): lo que comparten sus pruebas de integración. */
import { randomUUID } from 'node:crypto';
import { VERSIONES } from '@gesthor/catalogo';
import { Dinero } from '@gesthor/dominio';
import { contextoDeEvento } from '../../src/compartido/aplicacion/eventos/contexto-de-evento';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { ActivarPlan } from '../../src/modulos/cobros/aplicacion/activar-plan';
import { AplicarTransaccion } from '../../src/modulos/cobros/aplicacion/aplicar-transaccion';
import { ConsultarMiPlan } from '../../src/modulos/cobros/aplicacion/consultar-mi-plan';
import type { RepositorioOrdenes } from '../../src/modulos/cobros/aplicacion/puertos/ordenes';
import { MiPlanPg } from '../../src/modulos/cobros/infraestructura/mi-plan-pg';
import { CambiarDerechos } from '../../src/modulos/suscripciones/aplicacion/cambiar-derechos';
import { DerechosDePago } from '../../src/modulos/suscripciones/aplicacion/derechos-de-pago';
import { RepositorioDerechosPg } from '../../src/modulos/suscripciones/infraestructura/repositorio-derechos-pg';
import { pasarelaFalsa } from '../unitarias/cobros/ordenes-en-memoria';
import { CATALOGO_ABIERTO } from '../unitarias/suscripciones/derechos-en-memoria';
import { s } from './apoyo-habitaciones';
import { alertas, crear, ordenes, type prepararCobros } from './apoyo-ordenes-plan';

const ejecutor = {
  ejecutar: <T>(
    ctx: Parameters<typeof ejecutarEnEmpresa>[1],
    t: Parameters<typeof ejecutarEnEmpresa<T>>[2],
  ) => ejecutarEnEmpresa(s.app, ctx, t),
};
export const reloj = { ahora: () => new Date('2026-12-23T15:00:00Z') };
export const TOTAL = Dinero.dePesos(260_610n);
const aplicar = new AplicarTransaccion(
  ordenes,
  { reportarError: () => undefined, reportarAlerta: (m: string) => void alertas.push(m) },
  reloj,
);
export const activarCon = (repositorio: RepositorioOrdenes) =>
  new ActivarPlan(
    repositorio,
    new DerechosDePago(
      new CambiarDerechos(new RepositorioDerechosPg(ejecutor), {
        vigenteEn: () => CATALOGO_ABIERTO,
        versiones: VERSIONES.map(() => CATALOGO_ABIERTO),
      }),
    ),
    ({ empresaId, usuarioId }, sedeId) => contextoDeEvento({ empresaId, usuarioId, sedeId }),
  );
export const miPlan = new ConsultarMiPlan(
  new MiPlanPg(ejecutor),
  pasarelaFalsa('real').pasarela,
  reloj,
);

type Cobros = Awaited<ReturnType<typeof prepararCobros>>;

/** Una orden con un pago real abierto, en el hotel de `c.hotel`. */
export async function abrirReal(c: Cobros) {
  const p = c.pedido();
  await crear.ejecutar(c.hotel, p);
  const referencia = `gta-${randomUUID().replaceAll('-', '')}`;
  await ordenes.cambiar(c.hotel, p.ordenId, (o) =>
    o.abrirPago({
      referencia,
      modo: 'real',
      creadoEn: reloj.ahora(),
      venceEn: new Date('2026-12-23T15:30:00Z'),
    }),
  );
  const id = randomUUID();
  const resuelve = (estado: 'aprobado' | 'anulado') =>
    aplicar.ejecutar(c.hotel, p.ordenId, {
      id,
      referencia,
      estado,
      monto: TOTAL,
      motivoRechazo: null,
    });
  return { ...p, resuelve };
}
export const movimientosDe = async (empresaId: string) =>
  (
    await s.admin.pool.query<{ sede_id: string; tipo: string; modulo: string }>(
      `SELECT sede_id, tipo, modulo FROM movimientos_derecho WHERE empresa_id = $1 ORDER BY id`,
      [empresaId],
    )
  ).rows;

/** La oferta de prueba no trae módulos: se le ponen a la orden al leerla. */
export async function realConServicios(c: Cobros) {
  await c.conPago();
  const o = await abrirReal(c);
  const conModulos: RepositorioOrdenes = {
    crear: (...args) => ordenes.crear(...args),
    cambiar: (...args) => ordenes.cambiar(...args),
    leer: async (...args) => {
      const orden = await ordenes.leer(...args);
      return orden && { ...orden, modulosDelPlan: ['servicios'] };
    },
  };
  return { ...o, activar: activarCon(conModulos) };
}
