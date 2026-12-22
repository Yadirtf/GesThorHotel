import { GRUPOS_MENU, type AtajoMenu, type EntradaMenu } from '@/compartido/composicion';
import { estadoModulo, type SedeAcceso } from '@/funcionalidades/acceso';

export interface EntradaVisible extends EntradaMenu {
  /** El módulo se apagó: se puede consultar, pero no cambiar. */
  readonly soloLectura: boolean;
  /** Entró con PIN y esta pantalla le pedirá la contraseña (#66). */
  readonly pideContrasena: boolean;
}

/**
 * El menú de una persona en la sede donde trabaja: lo que su rol permite y su hotel tiene. Lo que nunca se
 * contrató no aparece; lo que se apagó sigue en su lugar, en solo lectura, porque sus datos siguen ahí.
 */
export function armarMenu(
  entradas: readonly EntradaMenu[],
  sede: SedeAcceso,
  sesionConPin = false,
): readonly EntradaVisible[] {
  return entradas
    .filter(({ permiso }) => sede.permisos.includes(permiso))
    .flatMap((entrada) => {
      const estado = estadoModulo(sede, entrada.modulo);
      return estado === 'sin-contratar'
        ? []
        : [
            {
              ...entrada,
              soloLectura: estado === 'solo-lectura',
              pideContrasena: sesionConPin && entrada.conPin !== true,
            },
          ];
    })
    .toSorted(
      (a, b) => GRUPOS_MENU.indexOf(a.grupo) - GRUPOS_MENU.indexOf(b.grupo) || a.orden - b.orden,
    );
}

const MAXIMO_ATAJOS = 4;

export interface AtajoVisible extends AtajoMenu {
  readonly icono: EntradaMenu['icono'];
  readonly pideContrasena: boolean;
}

/** Las tareas más usadas de lo que se ve en el menú. Con el módulo apagado no hay nada que hacer, solo consultar. */
export function atajosDe(menu: readonly EntradaVisible[]): readonly AtajoVisible[] {
  return menu
    .flatMap(({ atajo, icono, soloLectura, pideContrasena }) =>
      atajo && !soloLectura ? [{ ...atajo, icono, pideContrasena }] : [],
    )
    .slice(0, MAXIMO_ATAJOS);
}
