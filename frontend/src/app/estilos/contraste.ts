/**
 * Utilidades para verificar en pruebas que los tokens de tema.css cumplen WCAG.
 * Solo las usan las pruebas; viven junto a la hoja de estilos que comprueban.
 */

/** Lee las variables `--nombre: #rrggbb;` del bloque cuyo selector es exactamente `selector`. */
export function leerTokens(css: string, selector: string): Record<string, string> {
  const inicio = css.indexOf(`${selector} {`);
  if (inicio < 0) throw new Error(`No está el bloque ${selector}`);
  const bloque = css.slice(inicio, css.indexOf('}', inicio));
  const tokens: Record<string, string> = {};
  for (const [, nombre, valor] of bloque.matchAll(/--([a-z-]+):\s*([^;]+);/gi)) {
    if (!nombre || !valor) continue;
    // Solo hexadecimales: otro formato haría que la prueba no pudiera medir el contraste.
    if (!/^#[0-9a-f]{6}$/i.test(valor.trim())) throw new Error(`--${nombre} no es #rrggbb`);
    tokens[nombre] = valor.trim();
  }
  return tokens;
}

function luminancia(hex: string): number {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`"${hex}" no es un color hexadecimal`);
  const canales = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r = 0, g = 0, b = 0] = canales.map((c) =>
    c <= 0.039_28 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Razón de contraste WCAG 2.x entre dos colores (de 1 a 21). */
export function contraste(a: string, b: string): number {
  const [clara, oscura] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return ((clara ?? 0) + 0.05) / ((oscura ?? 0) + 0.05);
}
