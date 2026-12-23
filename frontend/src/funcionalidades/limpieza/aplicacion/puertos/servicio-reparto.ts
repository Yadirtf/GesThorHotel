import type { CambioReparto, Reparto, RespuestaReparto } from '../../dominio/reparto';

export interface ServicioReparto {
  readonly consultar: () => RespuestaReparto<Reparto>;
  /** `fecha`: la del reparto que se vio. Todos los cambios o ninguno; repetirlos no cambia nada. */
  readonly guardar: (
    fecha: string,
    cambios: readonly CambioReparto[],
  ) => RespuestaReparto<undefined>;
}
