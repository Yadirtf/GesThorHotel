import { exito, type Fecha, fallo, type Resultado } from '@gesthor/dominio';
import { type ErrorFolio, errorFolio } from './errores-folio';
import { admiteConsumos, type Cuenta } from './folio';
import { claseDe, type MotivoAnulacion, type Movimiento, type MovimientoNuevo } from './movimiento';
import { repartoDe, type Repartos } from './reparto';
import { quedaAFavor, subcuentasDe } from './subcuentas';
import { type Traslado, yaPaso } from './traslado';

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
  leida: CuentaLeida,
  inverso: MovimientoNuevo,
  hoy: Fecha,
): boolean => {
  if (inverso.tipo !== 'consumo') return false;
  const { antes, despues } = conYSin(leida, inverso);
  return !admiteConsumos(leida.cuenta, hoy) || quedaAFavor(antes, despues);
};

/**
 * Le quitaría a la empresa algo que ya debe (#101): un consumo que iba en lo que se le pasó, o una devolución que lo
 * aumentó. Primero se deshace el traslado. Un pago anulado no: solo falta otra vez.
 */
export function quitaLoQueDebeLaEmpresa(
  { movimientos, repartos, traslados }: CuentaLeida,
  movimientoId: string,
): boolean {
  const original = movimientos.find((m) => m.id === movimientoId);
  if (!original || claseDe(original) === 'pago') return false;
  const partes = repartoDe(repartos, movimientoId);
  return yaPaso(traslados, original.registradoEn, (n) =>
    original.tipo === 'pago' ? n === original.cuenta : (partes[n - 1] ?? 0) > 0,
  );
}

interface CuentaLeida {
  readonly cuenta: Cuenta;
  readonly movimientos: readonly Movimiento[];
  readonly repartos: Repartos;
  readonly traslados: readonly Traslado[];
}
const conYSin = (
  { cuenta, movimientos, repartos, traslados }: CuentaLeida,
  inverso: MovimientoNuevo,
) => ({
  antes: subcuentasDe(cuenta, movimientos, repartos, traslados),
  despues: subcuentasDe(cuenta, [...movimientos, inverso], repartos, traslados),
});
