const PARTICULAS = new Set(['de', 'del', 'la', 'las', 'los', 'y']);

/** «MARÍA DE LOS ÁNGELES» se lee mejor como lo escribiría recepción. */
export const comoSeEscribe = (texto: string): string =>
  texto
    .toLocaleLowerCase('es-CO')
    .split(' ')
    .filter(Boolean)
    .map((palabra, i) =>
      i > 0 && PARTICULAS.has(palabra)
        ? palabra
        : palabra.replace(/^\p{L}/u, (inicial) => inicial.toLocaleUpperCase('es-CO')),
    )
    .join(' ');

const MAYORIA_DE_EDAD = 18;

/** `AAAAMMDD`. Los documentos de un menor son de otra clase y se registran aparte. */
export function esMayor(nacimiento: string, hoy: Date): boolean {
  if (!/^\d{8}$/.test(nacimiento)) return false;
  const cumple = Number(nacimiento) + MAYORIA_DE_EDAD * 10_000;
  return cumple <= hoy.getFullYear() * 10_000 + (hoy.getMonth() + 1) * 100 + hoy.getDate();
}
