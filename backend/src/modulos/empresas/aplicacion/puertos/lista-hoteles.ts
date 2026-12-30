import type { SesionDeOperador } from '../../../../compartido/aplicacion/puertos/verificador-operador';

/** Un hotel en la lista de clientes de la consola (#112). Sin el NIT: el de una persona natural es su cédula. */
export interface HotelDeLista {
  readonly hotelId: string;
  readonly razonSocial: string;
  readonly registradoEn: Date;
  /** Solo las activas, en el orden en que se crearon. */
  readonly sedes: readonly { readonly nombre: string }[];
}

export interface PaginaDeHoteles {
  /** El último hotel de la página anterior; null: desde el principio. */
  readonly despuesDe: string | null;
  readonly cuantos: number;
}

/** Los hoteles registrados, el más nuevo primero. La base comprueba que la sesión sea de un operador. */
export interface ListaHoteles {
  leer(
    sesion: SesionDeOperador,
    pagina: PaginaDeHoteles,
  ): Promise<readonly HotelDeLista[] | 'sin-permiso'>;
}

export const LISTA_HOTELES = Symbol('ListaHoteles');
