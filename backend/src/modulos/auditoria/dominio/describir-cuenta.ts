import { diferencias } from './diferencias';
import { type Carga, texto, valorSimple } from './leer-carga';
import type { CampoCambiado } from './movimiento';

export const reserva = (c: Carga) => ({
  referencia: valorSimple(c.numero),
  huespedId: texto(c.huespedId),
});
/** El responsable de un grupo es un huésped (#93). */
export const grupo = (c: Carga) => ({
  referencia: valorSimple(c.numero),
  huespedId: texto(c.responsableId),
  cambios: diferencias(['habitaciones', 'entrada', 'salida', 'total'], {}, c),
});
export const reservaCancelada = (c: Carga) => ({
  ...reserva(c),
  cambios: diferencias(['penalidad', 'penalidadPerdonada'], {}, c),
});
/** Lo anulado va en «antes»: ya no cuenta. */
const anulacion =
  (...datos: readonly CampoCambiado[]) =>
  (c: Carga) => ({
    ...reserva(c),
    cambios: [...diferencias(datos, c, {}), ...diferencias(['motivoAnulacion'], {}, c)],
  });

/** Lo que pasa en la cuenta de una reserva (#86, #87). */
export const DE_LA_CUENTA = {
  'folios.consumo-cargado': (c: Carga) => ({
    ...reserva(c),
    cambios: diferencias(['consumo'], {}, c),
  }),
  'folios.pago-registrado': (c: Carga) => ({
    ...reserva(c),
    cambios: diferencias(['pago', 'medio'], {}, c),
  }),
  'folios.consumo-anulado': anulacion('consumo'),
  'folios.pago-anulado': anulacion('pago', 'medio'),
};
