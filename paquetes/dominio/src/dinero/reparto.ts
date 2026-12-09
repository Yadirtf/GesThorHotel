import { type ErrorDominio, errorDominio } from '../error-dominio.js';
import { type Resultado, exito, fallo } from '../resultado.js';
import { Dinero } from './dinero.js';

export type ErrorReparto = ErrorDominio<'dinero.reparto_invalido'>;

/** Tope de partes: un reparto viene de datos del usuario y no debe crear listas enormes. */
export const MAX_PARTES = 10_000;
/** Tope de cada peso (cabe un monto en centavos): evita operar con enteros gigantes. */
const MAX_PESO = 10n ** 18n;

/**
 * Reparte un monto en partes proporcionales a los pesos dados, sin perder ni inventar centavos:
 * la suma de las partes es siempre el total. Usa el método del mayor resto (Hamilton): cada parte
 * recibe su piso y los centavos que sobran van a los mayores restos; en empate, a la primera.
 * Una parte con peso 0 recibe 0. Pesos como centavos de cargos sirven para prorratear un pago.
 */
export function repartirProporcional(
  total: Dinero,
  pesos: readonly bigint[],
): Resultado<readonly Dinero[], ErrorReparto> {
  if (pesos.length === 0 || pesos.length > MAX_PARTES) {
    return fallo(errorReparto(`Se reparte entre 1 y ${MAX_PARTES} partes`));
  }
  if (pesos.some((peso) => peso < 0n || peso > MAX_PESO)) {
    return fallo(errorReparto('Cada peso debe estar entre 0 y 10^18'));
  }
  const sumaPesos = pesos.reduce((suma, peso) => suma + peso, 0n);
  if (sumaPesos === 0n) return fallo(errorReparto('Al menos un peso debe ser mayor que 0'));
  const signo = total.esNegativo() ? -1n : 1n;
  const absoluto = total.centavos * signo;
  const pisos = pesos.map((peso) => (absoluto * peso) / sumaPesos);
  const faltantes = absoluto - pisos.reduce((suma, piso) => suma + piso, 0n);
  const extras = new Set(
    faltantes === 0n
      ? []
      : indicesPorMayorResto(pesos, absoluto, sumaPesos).slice(0, Number(faltantes)),
  );
  return exito(
    pisos.map((piso, indice) =>
      Dinero.deCentavos((piso + (extras.has(indice) ? 1n : 0n)) * signo, total.moneda),
    ),
  );
}

/** Reparte en `partes` iguales; los centavos que no alcanzan para todos van a las primeras. */
export function repartirEnPartes(
  total: Dinero,
  partes: number,
): Resultado<readonly Dinero[], ErrorReparto> {
  if (!Number.isSafeInteger(partes) || partes < 1 || partes > MAX_PARTES) {
    return fallo(errorReparto(`Se reparte entre 1 y ${MAX_PARTES} partes`));
  }
  return repartirProporcional(
    total,
    Array.from({ length: partes }, () => 1n),
  );
}

function indicesPorMayorResto(
  pesos: readonly bigint[],
  absoluto: bigint,
  sumaPesos: bigint,
): number[] {
  return pesos
    .map((peso, indice) => ({ indice, resto: (absoluto * peso) % sumaPesos }))
    .sort((a, b) => {
      if (a.resto !== b.resto) return a.resto < b.resto ? 1 : -1;
      return a.indice - b.indice;
    })
    .map(({ indice }) => indice);
}

const errorReparto = (mensaje: string): ErrorReparto =>
  errorDominio('dinero.reparto_invalido', mensaje);
