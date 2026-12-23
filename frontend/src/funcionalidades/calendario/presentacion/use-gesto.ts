import { useEffect, useEffectEvent, useRef } from 'react';

/** Con menos de esto es un toque con la mano temblorosa, no un arrastre. */
const UMBRAL_PX = 6;
/** Cerca de la orilla la página corre sola, para llegar a otro piso sin soltar. */
const ORILLA_PX = 56;
const INTENCION_PX = 24;
const VELOCIDAD_PX_MS = 0.72;
/** Tras una pausa del navegador, la página no salta. */
const CUADRO_MAXIMO_MS = 50;

export interface Punto {
  readonly x: number;
  readonly y: number;
}
interface Gesto<T> {
  readonly que: T;
  readonly punteroId: number;
  readonly inicio: Punto;
  actual: Punto;
  arrastrando: boolean;
}

export interface AlArrastrar<T> {
  /** `dx`: cuánto se ha corrido desde donde se tomó. */
  readonly llevar: (que: T, lugar: { readonly dx: number; readonly y: number }) => void;
  /** Hasta dónde llega lo que queda fijo arriba: ahí debajo empieza la orilla. */
  readonly techo: () => number;
  readonly soltar: () => void;
  readonly dejar: () => void;
}

/**
 * Hacia dónde corre la página: -1 sube, 1 baja. Solo si se llevó hacia esa orilla: la que se tomó de la primera fila a la
 * vista, o de un borde para alargarla, no la mueve.
 */
const haciaDonde = (y: number, desde: number, techo: number): number => {
  if (y < desde - INTENCION_PX && y < Math.max(ORILLA_PX, techo + ORILLA_PX / 2)) return -1;
  return y > desde + INTENCION_PX && y > window.innerHeight - ORILLA_PX ? 1 : 0;
};
const pasoDe = (ms: number): number => VELOCIDAD_PX_MS * Math.min(CUADRO_MAXIMO_MS, ms);

/** Lo que se lleva en la mano, si algo. Escape lo deja todo como estaba. */
export function useGesto<T>({ llevar, techo, soltar, dejar }: AlArrastrar<T>) {
  const gesto = useRef<Gesto<T> | null>(null);
  const cuadro = useRef(0);

  const avisar = () => {
    const g = gesto.current;
    if (g?.arrastrando) llevar(g.que, { dx: g.actual.x - g.inicio.x, y: g.actual.y });
  };
  const terminar = (como: 'soltar' | 'dejar') => {
    const arrastraba = gesto.current?.arrastrando === true;
    gesto.current = null;
    cancelAnimationFrame(cuadro.current);
    if (arrastraba) (como === 'soltar' ? soltar : dejar)();
  };
  const correrPagina = (ahora: number, antes = ahora) => {
    const g = gesto.current;
    if (!g) return;
    const paso = haciaDonde(g.actual.y, g.inicio.y, techo()) * pasoDe(ahora - antes);
    if (paso !== 0) window.scrollBy(0, paso);
    cuadro.current = requestAnimationFrame((luego) => {
      correrPagina(luego, ahora);
    });
  };

  useEscape(() => {
    if (!gesto.current?.arrastrando) return false;
    terminar('dejar');
    return true;
  });
  useAlCorrerse(avisar);
  useEffect(
    () => () => {
      cancelAnimationFrame(cuadro.current);
    },
    [],
  );
  return {
    hay: () => gesto.current !== null,
    /** Solo cuenta el puntero que la tomó. */
    esDe: (punteroId: number) => gesto.current?.punteroId === punteroId,
    tomar: (que: T, punteroId: number, inicio: Punto) => {
      gesto.current = { que, punteroId, inicio, actual: inicio, arrastrando: false };
    },
    /** true la primera vez que se corre lo suficiente para ser un arrastre. */
    correr: (actual: Punto): boolean => {
      const g = gesto.current;
      if (!g) return false;
      g.actual = actual;
      const empieza =
        !g.arrastrando && Math.hypot(actual.x - g.inicio.x, actual.y - g.inicio.y) >= UMBRAL_PX;
      if (empieza) {
        g.arrastrando = true;
        cuadro.current = requestAnimationFrame((ahora) => {
          correrPagina(ahora);
        });
      }
      avisar();
      return empieza;
    },
    terminar,
  };
}

/** Si la página corre, por la orilla o con la rueda, bajo el puntero quieto queda otra habitación. */
function useAlCorrerse(avisar: () => void): void {
  const correrse = useEffectEvent(avisar);
  useEffect(() => {
    const escuchar = () => {
      correrse();
    };
    window.addEventListener('scroll', escuchar, { passive: true });
    return () => {
      window.removeEventListener('scroll', escuchar);
    };
  }, []);
}

/** `alEscapar` devuelve si había algo que dejar: así un Escape no hace dos cosas. */
function useEscape(alEscapar: () => boolean): void {
  const escapar = useEffectEvent((evento: KeyboardEvent) => {
    if (evento.key === 'Escape' && alEscapar()) evento.preventDefault();
  });
  useEffect(() => {
    const escuchar = (evento: KeyboardEvent) => {
      escapar(evento);
    };
    window.addEventListener('keydown', escuchar);
    return () => {
      window.removeEventListener('keydown', escuchar);
    };
  }, []);
}
