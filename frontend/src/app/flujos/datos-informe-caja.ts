import { exito } from '@gesthor/dominio';

import { type Manejadores, renderizarApp } from './app-falsa';
import { cierreDe, TURNO_ID } from './datos-caja';
import { conInformes } from './datos-informes';

// Datos de ejemplo del informe de caja (solo pruebas). En el hotel es miércoles 30 de diciembre de 2026.
export const RESUMEN = 'GET /api/v1/informes/caja';
export const CAJAS = 'GET /api/v1/informes/caja/turnos';
export const CAJA = 'GET /api/v1/informes/caja/turnos/{turnoId}';
export const RUTA_CAJA = `/informes/caja/${TURNO_ID}`;

export const LAURA = { miembroId: 'm2', nombre: 'Laura Gómez' };
export const LUIS = { miembroId: 'm3', nombre: 'Luis Pérez' };

const EN_CERO = {
  ...{ cobradoHuespedes: '0.00', cobradoEmpresas: '0.00', devuelto: '0.00', anulado: '0.00' },
  ...{ neto: '0.00', faltante: '0.00', sobrante: '0.00' },
};
export const mediosDe = (porMedio: Readonly<Record<string, object>> = {}) =>
  ['efectivo', 'tarjeta', 'nequi', 'transferencia'].map((medio) => ({
    ...{ medio, ...EN_CERO },
    ...porMedio[medio],
  }));
const EFECTIVO = {
  ...{ cobradoHuespedes: '900000.00', cobradoEmpresas: '200000.00', devuelto: '50000.00' },
  ...{ anulado: '-80000.00', neto: '970000.00', faltante: '5000.00', sobrante: '2000.00' },
};
export const resumenDe = (cambio: object = {}) => ({
  abiertas: { cuantas: 0, desde: null as string | null },
  medios: mediosDe({ efectivo: EFECTIVO }),
  personas: [
    { persona: LAURA, turnos: 2, medios: mediosDe({ efectivo: EFECTIVO }) },
    { persona: LUIS, turnos: 1, medios: mediosDe() },
  ],
  retenciones: [] as object[],
  hayMasRetenciones: false,
  anuladoDeAntes: [] as object[],
  ...cambio,
});
export const cerrada = (cambio: object = {}) => ({
  ...{ id: TURNO_ID, persona: LAURA as object | null, propia: false, base: '200000.00' },
  abiertaEn: '2026-12-29T12:00:00.000Z',
  cierre: cierreDe({}, { cerradaEn: '2026-12-29T23:00:00.000Z' }) as object | null,
  ...cambio,
});
export const cajaDe = (cambio: object = {}, turno: object = {}) => ({
  ...{ turno: cerrada(turno), devolucionesDeQuienCobro: 0, anulaciones: 0, ...cambio },
});
const suceso = { medio: 'efectivo', monto: '50000.00', registradaEn: '2026-12-29T15:00:00.000Z' };
export const devolucion = (id: string, cambio: object = {}) => ({
  ...{ id, ...suceso, reserva: 1006, deQuienCobro: false, anulada: false, ...cambio },
});
export const anulacion = (id: string, cambio: object = {}) => ({
  ...{ id, ...suceso, clase: 'pago', reserva: 1007 as number | null },
  ...{ empresa: null as string | null, motivo: 'valor-equivocado', persona: LUIS as object | null },
  ...cambio,
});
export const detalleDe = (cambio: object = {}) => ({
  ...{ turno: cerrada(), medios: mediosDe({ efectivo: EFECTIVO }) },
  ...{ devoluciones: [] as object[], anulaciones: [] as object[] },
  ...{ hayMasDevoluciones: false, hayMasAnulaciones: false },
  ...cambio,
});

export const abrirInformeCaja = (
  cambio: Manejadores = {},
  ruta = '/informes/caja',
  permisos?: readonly string[],
) =>
  renderizarApp(
    ruta,
    conInformes(
      {
        [RESUMEN]: () => exito(resumenDe()),
        [CAJAS]: () => exito({ turnos: [cajaDe()], siguiente: null }),
        [CAJA]: () => exito(detalleDe()),
        ...cambio,
      },
      permisos,
    ),
  );
