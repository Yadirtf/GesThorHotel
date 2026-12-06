import { crearErrorDominio, type ErrorDominio } from './error-dominio';
import { exito, fallo, type Resultado } from './resultado';

/**
 * Dinero en pesos colombianos representado en centavos con `bigint`.
 * Nunca se usa `number` (coma flotante) para montos: 0,1 + 0,2 no es 0,3.
 */
export interface Dinero {
  readonly centavos: bigint;
  readonly moneda: 'COP';
}

export type ErrorDinero = ErrorDominio<'monto-invalido'>;

const CENTAVOS_POR_PESO = 100n;
const PATRON_MONTO = /^(-)?(\d+)(?:[.,](\d{1,2}))?$/;

export function dineroDesdeCentavos(centavos: bigint): Dinero {
  return { centavos, moneda: 'COP' };
}

export function dineroDesdePesos(pesos: bigint): Dinero {
  return dineroDesdeCentavos(pesos * CENTAVOS_POR_PESO);
}

/** Interpreta un texto decimal exacto como "12500", "12500.5" o "-80,25" sin pasar por float. */
export function dineroDesdeTexto(texto: string): Resultado<Dinero, ErrorDinero> {
  const coincidencia = PATRON_MONTO.exec(texto.trim());
  if (!coincidencia) {
    return fallo(crearErrorDominio('monto-invalido', `El monto "${texto}" no es válido.`));
  }
  const [, signo, enteros = '0', decimales = ''] = coincidencia;
  const centavos = BigInt(enteros) * CENTAVOS_POR_PESO + BigInt(decimales.padEnd(2, '0'));
  return exito(dineroDesdeCentavos(signo ? -centavos : centavos));
}

export function sumarDinero(a: Dinero, b: Dinero): Dinero {
  return dineroDesdeCentavos(a.centavos + b.centavos);
}

export function restarDinero(a: Dinero, b: Dinero): Dinero {
  return dineroDesdeCentavos(a.centavos - b.centavos);
}

export function multiplicarDinero(dinero: Dinero, factor: bigint): Dinero {
  return dineroDesdeCentavos(dinero.centavos * factor);
}

export function sonIgualesDinero(a: Dinero, b: Dinero): boolean {
  return a.centavos === b.centavos;
}

/** Formatea en COP con `Intl` a partir de un texto decimal exacto (sin convertir a float). */
export function formatearDinero(dinero: Dinero, configuracionRegional = 'es-CO'): string {
  const negativo = dinero.centavos < 0n;
  const absoluto = negativo ? -dinero.centavos : dinero.centavos;
  const pesos = absoluto / CENTAVOS_POR_PESO;
  const centavos = absoluto % CENTAVOS_POR_PESO;
  const textoExacto = `${negativo ? '-' : ''}${pesos.toString()}.${centavos.toString().padStart(2, '0')}`;
  const formato = new Intl.NumberFormat(configuracionRegional, {
    style: 'currency',
    currency: dinero.moneda,
    minimumFractionDigits: centavos === 0n ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return formato.format(textoExacto as Intl.StringNumericLiteral);
}
