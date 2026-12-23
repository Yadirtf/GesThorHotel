import type { Nit } from '@gesthor/dominio';
import type { SesionDeOperador } from '../../../../compartido/aplicacion/puertos/verificador-operador';

/** Lo justo para que quien administra la plataforma confirme que es el hotel que busca (#74). */
export interface HotelParaOperador {
  readonly empresaId: string;
  readonly razonSocial: string;
  /** Solo las activas, en el orden en que se crearon. */
  readonly sedes: readonly { readonly sedeId: string; readonly nombre: string }[];
}

export interface BuscadorHoteles {
  /** null: ese NIT no se ha registrado. La base comprueba que la sesión sea de un operador. */
  porNit(sesion: SesionDeOperador, nit: Nit): Promise<HotelParaOperador | null | 'sin-permiso'>;
}

export const BUSCADOR_HOTELES = Symbol('BuscadorHoteles');
