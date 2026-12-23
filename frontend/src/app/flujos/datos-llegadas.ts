import { dia, estadiaDe, habitacionDe } from './datos-calendario';
import { FAMILIAR } from './datos-reservas';

// Datos de ejemplo de los flujos de llegadas (solo pruebas).
const llega = (numero: number, cambio: object = {}) =>
  estadiaDe({
    ...{ reservaId: `40000000-0000-4000-8000-00000000${numero}`, numero, huesped: null },
    ...cambio,
  });
export const LLEGA = llega(1001, { huesped: 'Luz Marina Pérez', tipoVendidoId: FAMILIAR });
export const SALE = {
  ...llega(1005, { entrada: dia(-3), salida: dia(0) }),
  huesped: 'Pedro Rojas',
};
export const DE_AYER = {
  ...llega(1006, { entrada: dia(-1), salida: dia(2) }),
  huesped: 'Ana Gil',
};
/** Una de cada: lista, por confirmar, sucia y fuera de servicio; y la de quien llegaba ayer. */
export const HOTEL = [
  habitacionDe('201', [LLEGA]),
  habitacionDe('202', [SALE, llega(1002)]),
  habitacionDe('203', [llega(1003)], { estado: 'sucia' }),
  habitacionDe('204', [llega(1004)], { estado: 'fuera-de-servicio' }),
  habitacionDe('205', [DE_AYER], { estado: 'sucia' }),
];
