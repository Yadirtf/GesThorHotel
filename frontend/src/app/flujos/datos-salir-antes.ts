import { exito, sumarDias } from '@gesthor/dominio';

import type { Manejadores } from './app-falsa';
import { llegadaDe } from './datos-check-in';
import { abrirCuenta, FOLIO, folioDe, renglon } from './datos-folios';
import { HOY, MANANA } from './datos-reservas';
import { AYER } from './datos-salida';

// Datos de ejemplo de quien se va antes de lo reservado (solo pruebas).
export const ANTES = 'PUT /api/v1/reservas/{reservaId}/salida/anticipada';
export const abono = (monto: string) =>
  renglon({ tipo: 'pago', concepto: null, medio: 'efectivo', monto });

/** Llegó en `desde`, reservó hasta dentro de tres días y paga $ 180.000 por noche; la API recuerda si se le quitaron. */
export function abrirAntes(
  { desde = AYER, pagado = '', aCargo = '0.00', cuantas = 4 } = {},
  cambio: Manejadores = {},
) {
  const estado = { noches: cuantas, version: 2 };
  const minima = desde === HOY ? MANANA : HOY;
  const folio = () => {
    const salida = sumarDias(desde, estado.noches);
    return folioDe(pagado ? [abono(pagado)] : [], {
      ...{ aCargo, version: estado.version, siSeVaHoy: minima < salida ? minima : null },
      saleDesde: estado.noches === 1 ? desde : salida,
      noches: Array.from({ length: estado.noches }, (_, i) => ({
        ...{ fecha: sumarDias(desde, i), precio: '180000.00' },
      })),
    });
  };
  const reserva = { entrada: desde, salida: sumarDias(desde, cuantas), llegada: llegadaDe() };
  const app = abrirCuenta(
    {
      [FOLIO]: () => exito(folio()),
      [ANTES]: () => {
        Object.assign(estado, { noches: 1, version: estado.version + 1 });
        return exito(folio());
      },
      ...cambio,
    },
    reserva,
  );
  return { ...app, estado, folio };
}
