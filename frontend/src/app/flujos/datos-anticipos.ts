import { exito, sumarDias } from '@gesthor/dominio';

import { type Manejadores, renderizarApp } from './app-falsa';
import { conCuenta } from './datos-folios';
import { G } from './datos-grupos';
import { HOY, reservaDe, ULTIMAS } from './datos-reservas';

// Datos de ejemplo de los flujos de anticipos (solo pruebas).
export const SIN_ANTICIPO = 'GET /api/v1/folios/sin-garantia';
/** Llega en cinco días. */
export const FUTURA = { entrada: sumarDias(HOY, 5), salida: sumarDias(HOY, 6) };
const DEL_GRUPO = { grupoId: G, numero: 12, responsable: 'Transportes Andinos' };

export const sinAnticipoDe = (cambio: object = {}) => {
  const { reservaId, numero, huesped, total } = reservaDe();
  return { reservaId, numero, huesped, total, grupo: null, ...FUTURA, ...cambio };
};
/** Dos de un mismo grupo: se le pide una sola vez. */
export const DE_GRUPO = [0, 1].map((i) =>
  sinAnticipoDe({
    reservaId: `40000000-0000-4000-8000-00000000000${i}`,
    ...{ numero: 1042 + i, huesped: null, grupo: DEL_GRUPO },
  }),
);

/** Una API con la reserva de ejemplo por llegar, sin pagos hasta que se le anote uno. */
export function abrirConAnticipos(ruta: string, cambio: Manejadores = {}, reserva: object = {}) {
  const suya = { ...FUTURA, ...reserva };
  const { manejadores, movimientos } = conCuenta({}, suya);
  return renderizarApp(ruta, {
    ...manejadores,
    [ULTIMAS]: () =>
      exito({
        reservas: [reservaDe(suya), reservaDe({ ...suya, reservaId: 'pagada', numero: 1050 })],
        siguiente: null,
      }),
    [SIN_ANTICIPO]: () =>
      exito({ reservas: movimientos.length > 0 ? [] : [sinAnticipoDe(reserva)], hayMas: false }),
    ...cambio,
  });
}
