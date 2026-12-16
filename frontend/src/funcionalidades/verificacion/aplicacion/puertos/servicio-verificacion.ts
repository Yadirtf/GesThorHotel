import type { Resultado } from '@gesthor/dominio';

import type {
  CambioCelular,
  ErrorVerificacion,
  EstadoVerificacion,
  Identidad,
} from '../../dominio/verificacion';

/** Lo que la verificación pide a la API (#176). */
export interface ServicioVerificacion {
  readonly estado: () => Promise<Resultado<EstadoVerificacion, ErrorVerificacion>>;
  readonly regenerarCodigos: (
    identidad: Identidad,
  ) => Promise<Resultado<readonly string[], ErrorVerificacion>>;
  readonly iniciarCambio: (
    identidad: Identidad,
  ) => Promise<Resultado<CambioCelular, ErrorVerificacion>>;
  readonly confirmarCambio: (
    desafio: string,
    codigo: string,
  ) => Promise<Resultado<void, ErrorVerificacion>>;
  readonly restablecer: (
    miembroId: string,
    identidad: Identidad,
  ) => Promise<Resultado<void, ErrorVerificacion>>;
}
