import { Dinero, exito, fallo, type Resultado } from '@gesthor/dominio';
import { type ErrorCaja, errorCaja } from './errores-caja';
import { type Medio, MEDIOS } from './movimiento';

export type PorMedio = Readonly<Record<Medio, Dinero>>;

/** De una lista: van a la actividad y no pueden traer datos de una persona (ADR-0016). */
export const MOTIVOS_DIFERENCIA = [
  'cambio-mal-dado',
  'gasto-o-retiro',
  'por-confirmar',
  'medio-equivocado',
  'otro-turno',
  'sin-explicacion',
] as const;
export type MotivoDiferencia = (typeof MOTIVOS_DIFERENCIA)[number];

/** Lo que se contó menos lo que debía haber: negativo si falta. */
export interface Diferencia {
  readonly medio: Medio;
  readonly valor: Dinero;
}
export interface DiferenciaExplicada extends Diferencia {
  readonly motivo: MotivoDiferencia;
}

/** El cambio y los gastos salen del cajón. Un gasto, o un pago que aún no aparece, solo explican que falte. */
const sirve = ({ medio, valor, motivo }: DiferenciaExplicada): boolean => {
  if (motivo === 'cambio-mal-dado') return medio === 'efectivo';
  if (motivo === 'gasto-o-retiro') return medio === 'efectivo' && valor.esNegativo();
  if (motivo === 'por-confirmar') return medio !== 'efectivo' && valor.esNegativo();
  return true;
};

export interface RenglonArqueo {
  readonly medio: Medio;
  readonly esperado: Dinero;
  readonly contado: Dinero;
  /** null: cuadró. */
  readonly motivo: MotivoDiferencia | null;
}

/** Un cero de más no pasa por un conteo. */
const MAXIMO_CONTADO = Dinero.dePesos(999_999_999_999n);

export const porMedio = (valor: (medio: Medio) => Dinero): PorMedio => ({
  efectivo: valor('efectivo'),
  tarjeta: valor('tarjeta'),
  nequi: valor('nequi'),
  transferencia: valor('transferencia'),
});

/** La base es efectivo. Las devoluciones ya vienen restadas. */
export const esperadoDe = (base: Dinero, recibido: PorMedio): PorMedio => ({
  ...recibido,
  efectivo: recibido.efectivo.sumar(base),
});

/** Sin centavos: no hay con qué pagarlos. */
export const esEnPesos = (monto: Dinero): boolean => monto.redondearAPesos().esIgualA(monto);
const absoluto = (monto: Dinero): Dinero => (monto.esNegativo() ? monto.negar() : monto);

/** Por Nequi o tarjeta se pudo devolver más de lo recibido; del cajón no sale lo que no hay. */
export function leerConteo(contado: PorMedio): Resultado<PorMedio, ErrorCaja> {
  const valido =
    !contado.efectivo.esNegativo() &&
    MEDIOS.every(
      (medio) => esEnPesos(contado[medio]) && !absoluto(contado[medio]).esMayorQue(MAXIMO_CONTADO),
    );
  return valido ? exito(contado) : fallo(errorCaja('caja.conteo_invalido'));
}

export type Arqueo =
  | { readonly cierra: true; readonly renglones: readonly RenglonArqueo[] }
  | { readonly cierra: false; readonly diferencias: readonly Diferencia[] };

/**
 * Compara lo contado con lo que debía haber. Cierra si todo cuadra o si cada diferencia, tal como está ahora, trae su
 * motivo: si algo cambió mientras se contaba, se vuelve a mostrar.
 */
export function arquear(
  esperado: PorMedio,
  contado: PorMedio,
  explicadas: readonly DiferenciaExplicada[],
): Resultado<Arqueo, ErrorCaja> {
  if (explicadas.some((una) => !sirve(una))) {
    return fallo(errorCaja('caja.motivo_invalido'));
  }
  const diferencias = MEDIOS.map((medio) => ({
    medio,
    valor: contado[medio].restar(esperado[medio]),
  })).filter(({ valor }) => !valor.esCero());
  const explicada = ({ medio, valor }: Diferencia) =>
    explicadas.find((e) => e.medio === medio && e.valor.esIgualA(valor));
  if (explicadas.length !== diferencias.length || !diferencias.every(explicada)) {
    // Explicó algo que ya no está: si ahora todo cuadra, se cierra sin motivos.
    if (diferencias.length > 0) return exito({ cierra: false, diferencias });
  }
  return exito({
    cierra: true,
    renglones: MEDIOS.map((medio) => {
      const suya = diferencias.find((d) => d.medio === medio);
      return {
        ...{ medio, esperado: esperado[medio], contado: contado[medio] },
        motivo: (suya && explicada(suya)?.motivo) ?? null,
      };
    }),
  });
}

/** El mismo cierre enviado otra vez: el mismo conteo y los mismos motivos. */
export const mismoCierre = (
  renglones: readonly RenglonArqueo[],
  contado: PorMedio,
  explicadas: readonly DiferenciaExplicada[],
): boolean =>
  renglones.every(
    (r) =>
      r.contado.esIgualA(contado[r.medio]) &&
      // Cerró cuadrada aunque trajera un motivo de más: lo que vale es lo guardado.
      (r.motivo === null || explicadas.some((e) => e.medio === r.medio && e.motivo === r.motivo)),
  );
