import type { RespuestaAvisos } from '../../dominio/aviso-modulo';

export interface ServicioCortesias {
  /** Las pruebas y los regalos del hotel de la sesión que terminan pronto o acaban de terminar. */
  readonly avisos: () => RespuestaAvisos;
}
