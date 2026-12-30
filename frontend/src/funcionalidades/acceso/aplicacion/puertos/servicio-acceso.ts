import type { Resultado } from '@gesthor/dominio';

import type { ErrorAcceso, MiAcceso } from '../../dominio/acceso';

export interface ServicioAcceso {
  readonly consultar: () => Promise<Resultado<MiAcceso, ErrorAcceso>>;
}

/**
 * Dónde queda la sede elegida, por miembro. `activaDe` es la que viaja ya en cada petición de esta pestaña;
 * `guardada`, la que eligió la última vez en este equipo, para no preguntarle cada mañana.
 */
export interface PreferenciaSede {
  /**
   * La de este instante, y siempre esa. Al entrar o salir de una visita de soporte (#118) cambia la vigente: una respuesta
   * que llega tarde se anota en la de cuando se pidió.
   */
  readonly deAhora: () => PreferenciaSede;
  readonly activaDe: (miembroId: string) => string | null;
  readonly guardada: (miembroId: string) => string | null;
  readonly fijar: (miembroId: string, sedeId: string | null) => void;
}
