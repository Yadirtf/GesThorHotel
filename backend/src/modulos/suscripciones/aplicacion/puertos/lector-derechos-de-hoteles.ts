import type { SesionDeOperador } from '../../../../compartido/aplicacion/puertos/verificador-operador';
import type { MovimientoDeSede } from './lector-derechos';

export interface MovimientoDeHotel extends MovimientoDeSede {
  readonly hotelId: string;
}

/**
 * Los movimientos de las sedes activas de varios hoteles, en orden de registro. Le falta lo ya vencido: sirve para saber
 * qué está activo, no qué hubo. La base comprueba que la sesión sea de un operador.
 */
export interface LectorDerechosDeHoteles {
  leer(
    sesion: SesionDeOperador,
    hoteles: readonly string[],
  ): Promise<readonly MovimientoDeHotel[] | 'sin-permiso'>;
}

export const LECTOR_DERECHOS_DE_HOTELES = Symbol('LectorDerechosDeHoteles');
