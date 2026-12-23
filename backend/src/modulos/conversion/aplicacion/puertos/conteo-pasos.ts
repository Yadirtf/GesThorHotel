import type { SesionDeOperador } from '../../../../compartido/aplicacion/puertos/verificador-operador';
import type { Conversion, Paso, Periodo } from '../../dominio/pasos';

export const CONTEO_PASOS = Symbol('ConteoPasos');

export interface ConteoPasos {
  /** false si otra petición tenía ocupado el conteo de hoy: no espera. */
  sumar(paso: Paso): Promise<boolean>;
  /** 'sin-permiso' si la sesión ya no es de un operador. Un paso al que nadie llegó vale 0. */
  totales(sesion: SesionDeOperador, dias: Periodo): Promise<Conversion | 'sin-permiso'>;
}
