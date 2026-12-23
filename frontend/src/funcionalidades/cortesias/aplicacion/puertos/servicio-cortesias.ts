import type { AvisoModulo, Cortesia, Hotel, Respuesta } from '../../dominio/cortesia';

export interface ServicioCortesias {
  readonly buscar: (nit: string) => Respuesta<Hotel>;
  /** Devuelve el hotel como quedó. */
  readonly dar: (cortesia: Cortesia) => Respuesta<Hotel>;
  /** Las pruebas y los regalos del hotel de la sesión que terminan pronto o acaban de terminar. */
  readonly avisos: () => Respuesta<readonly AvisoModulo[]>;
}
