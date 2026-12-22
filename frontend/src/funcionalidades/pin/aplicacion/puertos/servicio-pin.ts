import type { Resultado } from '@gesthor/dominio';

import type { ErrorMiPin, MiPin } from '../../dominio/mi-pin';

/** El PIN de quien tiene la sesión (#66). */
export interface ServicioPin {
  readonly estado: () => Promise<Resultado<MiPin, ErrorMiPin>>;
  readonly definir: (pin: string, contrasena: string) => Promise<Resultado<void, ErrorMiPin>>;
  readonly quitar: () => Promise<Resultado<void, ErrorMiPin>>;
}
