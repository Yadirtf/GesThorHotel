import { Dinero, exito, fallo, type Resultado } from '@gesthor/dominio';
import { errorCompanias, type ErrorCompanias } from './errores-companias';

export const PLAZO_MAXIMO = 90;
const CUPO_MINIMO = Dinero.dePesos(1n);
const CUPO_MAXIMO = Dinero.dePesos(1_000_000_000n);

/** Cuánto puede deber y hasta cuándo. */
export interface Credito {
  readonly plazoDias: number;
  /** Lo máximo que puede deber al tiempo; null, sin tope. */
  readonly cupo: Dinero | null;
}

export interface CreditoPedido {
  readonly plazoDias: number;
  readonly cupo: string | null;
}

export function leerCredito(
  pedido: CreditoPedido | null,
): Resultado<Credito | null, ErrorCompanias> {
  if (pedido === null) return exito(null);
  const { plazoDias } = pedido;
  if (!Number.isInteger(plazoDias) || plazoDias < 1 || plazoDias > PLAZO_MAXIMO) {
    return fallo(errorCompanias('compania.plazo_invalido'));
  }
  if (pedido.cupo === null) return exito({ plazoDias, cupo: null });
  const cupo = leerCupo(pedido.cupo);
  return cupo ? exito({ plazoDias, cupo }) : fallo(errorCompanias('compania.cupo_invalido'));
}

/** Pesos enteros dentro de los límites, o null. */
function leerCupo(texto: string): Dinero | null {
  const leido = Dinero.deTextoNoNegativo(texto);
  if (!leido.ok) return null;
  const cupo = leido.valor;
  const entero = cupo.redondearAPesos().esIgualA(cupo);
  return entero && !cupo.esMenorQue(CUPO_MINIMO) && !cupo.esMayorQue(CUPO_MAXIMO) ? cupo : null;
}
