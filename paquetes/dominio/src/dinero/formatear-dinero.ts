import type { Dinero } from './dinero.js';

/**
 * Formatea con `Intl` para mostrar, p. ej. "$ 1.250.000" o "$ 12.500,50".
 * Pasa a Intl el texto decimal exacto (nunca un number), así no pierde precisión.
 */
export function formatearDinero(dinero: Dinero, configuracionRegional = 'es-CO'): string {
  const formato = new Intl.NumberFormat(configuracionRegional, {
    style: 'currency',
    currency: dinero.moneda,
    minimumFractionDigits: dinero.centavos % 100n === 0n ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return formato.format(dinero.aTexto() as Intl.StringNumericLiteral);
}
