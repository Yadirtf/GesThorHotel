/** La carga viene de la base y puede ser de una versión vieja: lo que no cuadra se omite, nunca falla. */
export type Carga = Readonly<Record<string, unknown>>;

export const objeto = (valor: unknown): Carga =>
  typeof valor === 'object' && valor !== null && !Array.isArray(valor) ? (valor as Carga) : {};
export const lista = (valor: unknown): readonly Carga[] =>
  Array.isArray(valor) ? valor.map(objeto) : [];
export const texto = (valor: unknown): string | null => (typeof valor === 'string' ? valor : null);
export const textos = (valor: unknown): readonly string[] =>
  Array.isArray(valor) ? valor.filter((v) => typeof v === 'string') : [];
/** Un número, un sí o no, o un texto, como texto; null si no hay. */
export const valorSimple = (valor: unknown): string | null =>
  typeof valor === 'number' || typeof valor === 'boolean' ? String(valor) : texto(valor);
