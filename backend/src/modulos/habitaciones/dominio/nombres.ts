import { leerTextoVisible } from '../../../compartido/dominio/nombre-persona';

/** El nombre como se guarda (NFC, espacios colapsados, sin invisibles), o null si no sirve. */
export const leerNombre = (texto: string, minimo: number, maximo: number): string | null =>
  // Primero NFC: el largo se cuenta igual que en la base.
  leerTextoVisible(texto.normalize('NFC'), { minimo, maximo });

/** Lo que hace único a un nombre: mayúsculas, espacios de más y tildes sueltas no distinguen dos. */
export const clave = (texto: string): string =>
  texto.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('es-CO');

/** Mayúsculas no distinguen dos nombres; el índice único de la base (lower) respalda esta regla. */
export const mismoNombre = (a: string, b: string): boolean =>
  a.toLocaleLowerCase('es-CO') === b.toLocaleLowerCase('es-CO');
