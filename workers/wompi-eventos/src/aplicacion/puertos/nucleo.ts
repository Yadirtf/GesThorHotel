import { type RespuestaEntrega } from '../../dominio/entrega.js';

export interface Nucleo {
  /** Le dice al núcleo qué transacción mirar. No falla: si algo sale mal es `sin-respuesta`. */
  avisar(transaccionId: string): Promise<RespuestaEntrega>;
}
