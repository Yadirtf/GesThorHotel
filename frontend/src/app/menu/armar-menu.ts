import { GRUPOS_MENU, type AtajoMenu, type EntradaMenu } from '@/compartido/composicion';
import { estadoModulo, type SedeAcceso } from '@/funcionalidades/acceso';

export interface EntradaVisible extends EntradaMenu {
  /** El módulo se apagó: se puede consultar, pero no cambiar. */
  readonly soloLectura: boolean;
  /** Entró con PIN y esta pantalla le pedirá la contraseña (#66). */
  readonly pideContrasena: boolean;
  /** Solo ve su propia versión de la pantalla: no hay nada que buscar en ella. */
  readonly soloLoSuyo: boolean;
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
    .flatMap((entrada) => {
      const { permiso, tambienCon } = entrada;
      if (sede.permisos.includes(permiso)) return [{ ...entrada, soloLoSuyo: false }];
      return tambienCon && sede.permisos.includes(tambienCon.permiso)
        ? [{ ...entrada, atajo: tambienCon.atajo, soloLoSuyo: true }]
        : [];
    })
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

/** No tiene nada más que hacer que lo suyo: esa pantalla es su Inicio (#116). */
export const soloSuLista = (menu: readonly EntradaVisible[]): boolean =>
  menu.length === 1 && menu[0]?.ruta === '/limpieza' && menu[0].soloLoSuyo;

const MAXIMO_ATAJOS = 5;

export interface AtajoVisible extends AtajoMenu {
  readonly icono: EntradaMenu['icono'];
  readonly pideContrasena: boolean;
}

/** Las tareas más usadas de lo que se ve en el menú. Con el módulo apagado no hay nada que hacer, solo consultar. */
export function atajosDe(menu: readonly EntradaVisible[]): readonly AtajoVisible[] {
  return menu
    .flatMap(({ atajo, otroAtajo, icono, soloLectura, pideContrasena }) =>
      soloLectura
        ? []
        : [atajo, otroAtajo].flatMap((a) => (a ? [{ icono, ...a, pideContrasena }] : [])),
    )
    .slice(0, MAXIMO_ATAJOS);
}
