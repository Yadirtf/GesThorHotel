import type { FichaCliente, PaginaDeClientes, Respuesta, Retiro } from '../../dominio/cliente';
import type { Cortesia, Hotel } from '../../dominio/cortesia';

/** Lo que hace en la consola quien administra GesThorHotel. */
export interface ServicioClientes {
  /** Los hoteles, el más nuevo primero. `cursor`: el último que ya se ve. */
  readonly listar: (cursor?: string) => Respuesta<PaginaDeClientes>;
  readonly buscar: (nit: string) => Respuesta<Hotel>;
  readonly ver: (hotelId: string) => Respuesta<FichaCliente>;
  /** Devuelve el hotel como quedó. */
  readonly dar: (cortesia: Cortesia) => Respuesta<Hotel>;
  /** Devuelve el hotel como quedó. Repetirlo no retira nada más. */
  readonly retirar: (retiro: Retiro) => Respuesta<Hotel>;
}
