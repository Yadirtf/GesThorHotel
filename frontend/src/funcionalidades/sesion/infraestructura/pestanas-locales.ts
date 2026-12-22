import type { Pestanas } from '../aplicacion/puertos/pestanas';

const USO = 'gesthor.ultimo-uso';
const CIERRE = 'gesthor.sesion-cerrada';
const PENDIENTE = 'gesthor.cierre-pendiente';

/**
 * Las pestañas se hablan por localStorage. Si el navegador no deja guardar, cada una lleva lo suyo en memoria y el
 * corte lo hace la API.
 */
export function crearPestanasLocales(): Pestanas {
  const memoria = new Map<string, string>();
  const leer = (clave: string): string | null => {
    try {
      return globalThis.localStorage.getItem(clave);
    } catch {
      return memoria.get(clave) ?? null;
    }
  };
  const guardar = (clave: string, valor: string) => {
    memoria.set(clave, valor);
    try {
      globalThis.localStorage.setItem(clave, valor);
    } catch {
      // Modo privado o almacenamiento lleno: queda en memoria.
    }
  };
  let cierreVisto = leer(CIERRE);

  return {
    ultimoUso: () => {
      const momento = Number(leer(USO) ?? Number.NaN);
      return Number.isFinite(momento) ? momento : null;
    },
    anotarUso: (momento) => {
      guardar(USO, String(momento));
    },
    avisarCierre: () => {
      cierreVisto = crypto.randomUUID();
      guardar(CIERRE, cierreVisto);
    },
    alCerrarOtra: (accion) => {
      const revisar = () => {
        const cierre = leer(CIERRE);
        if (cierre === cierreVisto) return;
        cierreVisto = cierre;
        accion();
      };
      globalThis.addEventListener('storage', revisar);
      document.addEventListener('visibilitychange', revisar);
      return () => {
        globalThis.removeEventListener('storage', revisar);
        document.removeEventListener('visibilitychange', revisar);
      };
    },
    cierrePendiente: () => leer(PENDIENTE) === 'si',
    fijarCierrePendiente: (pendiente) => {
      guardar(PENDIENTE, pendiente ? 'si' : 'no');
    },
  };
}
