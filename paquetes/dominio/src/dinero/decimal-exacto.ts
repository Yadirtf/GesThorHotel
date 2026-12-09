/**
 * Conversión entre texto decimal y enteros escalados, sin pasar nunca por `number`.
 * Acepta punto o coma como separador decimal y no acepta separadores de miles.
 */

/** Lee "-125000,5" con hasta `maxDecimales` decimales como entero escalado; null si no es válido. */
export function leerDecimal(
  texto: string,
  maxEnteros: number,
  maxDecimales: number,
): bigint | null {
  const patron = new RegExp(`^(-)?(\\d{1,${maxEnteros}})(?:[.,](\\d{1,${maxDecimales}}))?$`);
  const coincidencia = patron.exec(texto.trim());
  if (!coincidencia) return null;
  const [, signo, enteros = '0', decimales = ''] = coincidencia;
  const escala = 10n ** BigInt(maxDecimales);
  const valor = BigInt(enteros) * escala + BigInt(decimales.padEnd(maxDecimales, '0'));
  return signo ? -valor : valor;
}

/** Escribe un entero escalado como decimal con punto, p. ej. (12550n, 2) → "125.50". */
export function escribirDecimal(valor: bigint, decimales: number): string {
  const negativo = valor < 0n;
  const absoluto = negativo ? -valor : valor;
  const escala = 10n ** BigInt(decimales);
  const fraccion = (absoluto % escala).toString().padStart(decimales, '0');
  return `${negativo ? '-' : ''}${(absoluto / escala).toString()}.${fraccion}`;
}
