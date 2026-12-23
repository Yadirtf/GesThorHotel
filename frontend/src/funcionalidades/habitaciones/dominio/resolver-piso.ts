import type { Piso } from './inventario';

/** Lo que hace único a un nombre, igual que en la API: mayúsculas y espacios de más no distinguen dos. */
export const clave = (texto: string): string => limpiar(texto).toLocaleLowerCase('es-CO');

/** Lo que se copia de otra parte trae marcas invisibles y espacios raros: se quitan antes de comparar y enviar. */
export const limpiar = (texto: string): string =>
  texto
    .normalize('NFC')
    .replace(/[\p{Cf}\u115F\u1160\u3164\uFFA0\u2800]/gu, '')
    .replace(/[\s\p{Cc}]+/gu, ' ')
    .trim();

const LARGO_PISO = 40;

export interface PisoResuelto {
  readonly nombre: string;
  readonly nuevo: boolean;
}

/** El piso que quiso decir: «2» y «Piso 2» son el mismo. null si el nombre no sirve. */
export function resolverPiso(texto: string, pisos: readonly Piso[]): PisoResuelto | null {
  const escrito = limpiar(texto);
  if (Array.from(escrito).length > LARGO_PISO || !/[\p{L}\p{N}]/u.test(escrito)) return null;
  const cifra = /^(?:piso )?(\d{1,3})$/i.exec(escrito)?.[1];
  const candidatos = cifra ? [escrito, `Piso ${cifra}`, cifra] : [escrito];
  for (const candidato of candidatos) {
    const suyo = pisos.find((p) => clave(p.nombre) === clave(candidato));
    if (suyo) return { nombre: suyo.nombre, nuevo: false };
  }
  return { nombre: cifra ? `Piso ${cifra}` : escrito, nuevo: true };
}
