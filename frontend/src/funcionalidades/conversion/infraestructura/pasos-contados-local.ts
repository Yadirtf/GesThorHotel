import type { PasosContados } from '../aplicacion/puertos/servicio-conversion';

const CLAVE = 'gesthor.pasos-armador';

/**
 * Qué pasos ya contó esta pestaña (#83). Solo guarda los nombres de los pasos, sin ningún identificador, y se borra al
 * cerrarla. Si el navegador no deja guardar, queda en memoria hasta recargar.
 */
export function crearPasosContados(): PasosContados {
  const pasos = new Set<string>(leer());
  return {
    tiene: (paso) => pasos.has(paso),
    anotar(paso) {
      pasos.add(paso);
      try {
        globalThis.sessionStorage.setItem(CLAVE, [...pasos].join(','));
      } catch {
        // Queda en memoria.
      }
    },
  };
}

function leer(): readonly string[] {
  try {
    return globalThis.sessionStorage.getItem(CLAVE)?.split(',') ?? [];
  } catch {
    return [];
  }
}
