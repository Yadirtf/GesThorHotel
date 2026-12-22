import type { EntradaMenu } from '@/compartido/composicion';

/**
 * Dos funcionalidades no pueden pedir la misma ruta ni el mismo lugar del menú: sin esto el orden dependería del
 * nombre de sus carpetas. Falla al arrancar y en las pruebas.
 */
export function validarMenu(entradas: readonly EntradaMenu[]): readonly EntradaMenu[] {
  const vistos = new Set<string>();
  for (const { ruta, grupo, orden } of entradas) {
    for (const clave of [`la ruta ${ruta}`, `el lugar ${String(orden)} de «${grupo}»`]) {
      if (vistos.has(clave)) throw new Error(`Menú: ${clave} está repetido.`);
      vistos.add(clave);
    }
  }
  return entradas;
}
