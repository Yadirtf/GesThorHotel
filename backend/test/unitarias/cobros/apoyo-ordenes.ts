import { Dinero } from '@gesthor/dominio';
import { AbrirPago } from '../../../src/modulos/cobros/aplicacion/abrir-pago';
import { AplicarTransaccion } from '../../../src/modulos/cobros/aplicacion/aplicar-transaccion';
import { AtenderAviso } from '../../../src/modulos/cobros/aplicacion/atender-aviso';
import { ConfirmarPago } from '../../../src/modulos/cobros/aplicacion/confirmar-pago';
import { CrearOrden } from '../../../src/modulos/cobros/aplicacion/crear-orden';
import type { PagosPorReferencia } from '../../../src/modulos/cobros/aplicacion/puertos/pagos-por-referencia';
import type { ModoPago, Transaccion } from '../../../src/modulos/cobros/dominio/pago';
import { contexto, IDS } from '../../integracion/rls/conexion-como-app';
import { ESENCIAL } from '../oferta-en-memoria';
import { ordenesEnMemoria, pasarelaFalsa, ventaDe } from './ordenes-en-memoria';

export const enA = contexto(IDS.empresaA, IDS.sedeA1);
export const enB = contexto(IDS.empresaB, IDS.sedeB1);
export const ordenId = '99999999-9999-4999-8999-999999999999';
export const pedido = {
  ordenId,
  oferta: 1,
  planId: ESENCIAL.planId,
  sedes: [{ sedeId: IDS.sedeA1, habitaciones: 20, modulos: [] }],
};
/** 20 × $6.000 y 19 % de IVA. */
export const TOTAL = Dinero.dePesos(142_800n);

export function armar(modo: ModoPago = 'prueba') {
  const memoria = ordenesEnMemoria();
  const falsa = pasarelaFalsa(modo);
  const vende = { numero: 1 as number | null };
  const reloj = { hora: new Date('2026-12-23T15:00:00Z') };
  const alertas: string[] = [];
  const errores: unknown[] = [];
  let n = 0;
  const relojFijo = { ahora: () => reloj.hora };
  const venta = ventaDe(vende);
  const { repositorio } = memoria;
  const crear = new CrearOrden(repositorio, venta, falsa.pasarela);
  const abrir = new AbrirPago(repositorio, venta, falsa.pasarela, relojFijo, () => `gta-${++n}`);
  const reportador = {
    reportarError: (e: unknown) => void errores.push(e),
    reportarAlerta: (mensaje: string) => void alertas.push(mensaje),
  };
  const aplicar = new AplicarTransaccion(repositorio, reportador, relojFijo);
  /** Solo se conoce la referencia de la orden de la empresa A. */
  const pagos: PagosPorReferencia = {
    ubicar: (referencia) =>
      Promise.resolve(
        referencia === 'gta-1'
          ? {
              empresaId: enA.empresaId,
              ordenId,
              sedeId: enA.sedeActivaId,
              usuarioId: enA.usuarioId,
            }
          : null,
      ),
  };
  return {
    ...memoria,
    ...falsa,
    vende,
    alertas,
    errores,
    orden: () => memoria.ordenes.get(`${IDS.empresaA}/${ordenId}`),
    /** Lo que Wompi dirá de esa transacción. */
    responde: (cambios: Partial<Transaccion> = {}) => {
      const base = {
        id: 'tx-1',
        referencia: 'gta-1',
        estado: 'aprobado',
        monto: TOTAL,
        motivoRechazo: null,
      } as const;
      const transaccion: Transaccion = { ...base, ...cambios };
      falsa.transacciones.set(transaccion.id, transaccion);
    },
    conPago: async () => {
      await crear.ejecutar(enA, pedido);
      await abrir.ejecutar(enA, ordenId);
    },
    pasan: (minutos: number) => {
      reloj.hora = new Date(reloj.hora.getTime() + minutos * 60_000);
    },
    crear,
    cerrado: new CrearOrden(repositorio, venta, null),
    abrir,
    confirmar: new ConfirmarPago(repositorio, falsa.pasarela, aplicar, reportador),
    atender: new AtenderAviso(pagos, falsa.pasarela, aplicar, reportador),
    sinLlaves: new AtenderAviso(pagos, null, aplicar, reportador),
  };
}
export const codigo = (r: { ok: boolean; error?: { codigo: string } }) =>
  r.ok ? 'ok' : r.error?.codigo;
