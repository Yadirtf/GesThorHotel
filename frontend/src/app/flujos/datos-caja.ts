import { exito } from '@gesthor/dominio';

import { type Manejadores, renderizarApp } from './app-falsa';
import { conReservas } from './datos-reservas';

// Datos de ejemplo de los flujos de la caja (solo pruebas).
export const MIA = 'GET /api/v1/caja';
export const ABRIR = 'POST /api/v1/caja/turnos';
export const TURNOS = 'GET /api/v1/caja/turnos';
export const TURNO = 'GET /api/v1/caja/turnos/{turnoId}';
export const CERRAR = 'POST /api/v1/caja/turnos/{turnoId}/cierre';
export const TURNO_ID = '70000000-0000-4000-8000-000000000001';
export const RUTA_CERRAR = `/caja/${TURNO_ID}/cerrar`;

export const haceHoras = (horas: number): string =>
  new Date(Date.now() - horas * 3_600_000).toISOString();

export const cajaAbierta = (cambio: object = {}) => ({
  ...{ id: TURNO_ID, base: '200000.00', abiertaEn: haceHoras(2) },
  ...cambio,
});
export const miCaja = (abierta: object | null, otrasAbiertas: readonly object[] = []) => ({
  abierta,
  otrasAbiertas,
});
const MEDIOS = ['efectivo', 'tarjeta', 'nequi', 'transferencia'] as const;
export const renglonDe = (medio: string, cambio: object = {}) => ({
  medio,
  esperado: '300000.00',
  contado: '300000.00',
  diferencia: '0.00',
  motivo: null as string | null,
  anuladoDespues: '0.00',
  ...cambio,
});
/** Con lo que no cuadró de cada medio. */
export const cierreDe = (porMedio: Readonly<Record<string, object>> = {}, cambio: object = {}) => ({
  cerradaEn: haceHoras(1),
  cerradaPor: null as object | null,
  arqueo: MEDIOS.map((medio) => renglonDe(medio, porMedio[medio])),
  ...cambio,
});
export const turnoDe = (cambio: object = {}) => ({
  id: TURNO_ID,
  persona: { miembroId: 'm1', nombre: 'Ana Gómez' },
  propia: true,
  base: '200000.00',
  abiertaEn: haceHoras(2),
  cierre: null as object | null,
  ...cambio,
});
export const DE_LAURA = {
  persona: { miembroId: 'm2', nombre: 'Laura Gómez' },
  propia: false,
};

/** Una API que abre la caja y no la abre dos veces. */
export function conCaja(cambio: Manejadores = {}, permisos: readonly string[] = []): Manejadores {
  let abierta: object | null = null;
  return {
    ...conReservas('folios.gestionar', ...permisos),
    [MIA]: () => exito(miCaja(abierta)),
    [ABRIR]: (cuerpo) => {
      const { turnoId, base } = cuerpo as Record<string, string>;
      abierta ??= cajaAbierta({ id: turnoId, base, abiertaEn: haceHoras(0) });
      return exito(miCaja(abierta));
    },
    [TURNOS]: () => exito({ turnos: [], siguiente: null }),
    [TURNO]: () => exito(turnoDe()),
    ...cambio,
  };
}
export const abrirApp = (ruta: string, cambio: Manejadores = {}, permisos?: readonly string[]) =>
  renderizarApp(ruta, conCaja(cambio, permisos));
