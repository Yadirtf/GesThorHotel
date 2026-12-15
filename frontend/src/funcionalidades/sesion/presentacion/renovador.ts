import type { CasosSesion } from '../aplicacion/casos-sesion';
import { esperaParaRenovar, type ErrorSesion } from '../dominio/sesion';

const REINTENTO_MS = 30_000;
/** Solo esto termina la sesión; un fallo pasajero (sin red, 503, 500) se reintenta sin sacar a nadie. */
const TERMINAN: ReadonlySet<ErrorSesion['tipo']> = new Set(['terminada', 'sin-acceso']);
const CASI_VENCIDO_MS = 5_000;

export interface Renovador {
  /** Programa la renovación para este vencimiento; null la detiene. */
  readonly programar: (venceEn: Date | null) => void;
  /** Al volver a la pestaña: si el token ya casi vence, renueva ya. */
  readonly revisarAlVolver: () => void;
}

/**
 * Renueva el token un minuto antes de que venza. El navegador frena los temporizadores de las pestañas
 * ocultas, por eso también se revisa al volver. Ante un fallo pasajero reintenta en 30 s; solo si la API
 * dice que la sesión terminó avisa con `alTerminar`.
 */
export function crearRenovador(casos: CasosSesion, alTerminar: () => void): Renovador {
  let venceEn: Date | null = null;
  let temporizador: ReturnType<typeof setTimeout> | undefined;

  const programar = (vence: Date | null, esperaMs?: number): void => {
    clearTimeout(temporizador);
    venceEn = vence;
    if (vence === null) return;
    temporizador = setTimeout(
      () => {
        void casos.renovar().then((r) => {
          if (r.ok) programar(r.valor);
          else if (!TERMINAN.has(r.error.tipo)) programar(vence, REINTENTO_MS);
          else {
            programar(null);
            alTerminar();
          }
        });
      },
      esperaMs ?? esperaParaRenovar(vence, new Date()),
    );
  };

  return {
    programar: (vence) => {
      programar(vence);
    },
    revisarAlVolver: () => {
      if (venceEn !== null && esperaParaRenovar(venceEn, new Date()) <= CASI_VENCIDO_MS) {
        programar(venceEn, 0);
      }
    },
  };
}
