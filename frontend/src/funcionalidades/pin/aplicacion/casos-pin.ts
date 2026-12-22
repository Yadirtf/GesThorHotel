import { fallo, type Resultado } from '@gesthor/dominio';

import { type ErrorMiPin, validarPin, type ValoresPin } from '../dominio/mi-pin';
import type { ServicioPin } from './puertos/servicio-pin';

export interface CasosPin extends Pick<ServicioPin, 'estado' | 'quitar'> {
  readonly guardar: (valores: ValoresPin) => Promise<Resultado<void, ErrorMiPin>>;
}

/** La API decide; aquí se evita una llamada que de seguro fallará. */
export function crearCasosPin(servicio: ServicioPin): CasosPin {
  return {
    estado: servicio.estado,
    quitar: servicio.quitar,
    guardar: async (valores) => {
      const validado = validarPin(valores);
      if (!validado.ok) return fallo({ tipo: 'campos', campos: validado.error });
      return servicio.definir(valores.pin, valores.contrasena);
    },
  };
}
