import type { Nit } from '@gesthor/dominio';
import type { SesionDeOperador } from '../../../../compartido/aplicacion/puertos/verificador-operador';

/** Un hotel para quien administra la plataforma: confirma que es el que busca (#74) y encabeza su ficha (#112). */
export interface HotelParaOperador {
  readonly hotelId: string;
  readonly nit: string;
  readonly razonSocial: string;
  readonly registradoEn: Date;
  /** Solo las activas, en el orden en que se crearon. */
  readonly sedes: readonly { readonly sedeId: string; readonly nombre: string }[];
}

export interface BuscadorHoteles {
  /** null: ese NIT no se ha registrado. La base comprueba que la sesión sea de un operador. */
  porNit(sesion: SesionDeOperador, nit: Nit): Promise<HotelParaOperador | null | 'sin-permiso'>;
  /** null: ese hotel no existe. */
  porId(
    sesion: SesionDeOperador,
    hotelId: string,
  ): Promise<HotelParaOperador | null | 'sin-permiso'>;
}

export const BUSCADOR_HOTELES = Symbol('BuscadorHoteles');
