import { exito, type Fecha, fallo, type Resultado } from '@gesthor/dominio';
import { type ErrorFolio, errorFolio } from './errores-folio';
import { admiteConsumos, type Cuenta } from './folio';
import type { MotivoAnulacion, Movimiento, MovimientoNuevo } from './movimiento';
import type { Repartos } from './reparto';
import { quedaAFavor, subcuentasDe } from './subcuentas';

export interface PedidoDeAnulacion {
  /** El renglón equivocado. */
  readonly movimientoId: string;
  readonly tipo: Movimiento['tipo'];
  readonly motivo: MotivoAnulacion;
}

/**
 * El inverso completo de un renglón; null si ya estaba anulado por lo mismo, que es el mismo pedido repetido. Se puede
 * siempre: en una cuenta llena, de una reserva que terminó o que se canceló.
 */
export function anulacionDe(
  movimientos: readonly Movimiento[],
  { movimientoId, tipo, motivo }: PedidoDeAnulacion,
  id: string,
): Resultado<MovimientoNuevo | null, ErrorFolio> {
  const original = movimientos.find((m) => m.id === movimientoId && m.tipo === tipo);
  if (!original) return fallo(errorFolio('folio.movimiento_no_encontrado'));
  if (original.anulacion) return fallo(errorFolio('folio.es_anulacion'));
  const previa = movimientos.find((m) => m.anulacion?.anulaId === movimientoId);
  if (previa) {
    return previa.anulacion?.motivo === motivo
      ? exito(null)
      : fallo(errorFolio('folio.ya_anulado'));
  }
  return exito({
    ...original,
    id,
    monto: original.monto.negar(),
    anulacion: { anulaId: movimientoId, motivo },
  });
}

/**
 * Quitar un consumo ya pagado, o de una estadía que terminó, justificaría sacar dinero de la caja: eso lo decide quien
 * también puede anular pagos. Se mira cada cuenta: que otra deba no lo compensa.
 */
export const pideAutorizacion = (
  cuenta: Cuenta,
  movimientos: readonly Movimiento[],
  repartos: Repartos,
  inverso: MovimientoNuevo,
  hoy: Fecha,
): boolean =>
  inverso.tipo === 'consumo' &&
  (!admiteConsumos(cuenta, hoy) ||
    quedaAFavor(
      subcuentasDe(cuenta, movimientos, repartos),
      subcuentasDe(cuenta, [...movimientos, inverso], repartos),
    ));
