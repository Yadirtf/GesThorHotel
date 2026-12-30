import type { CodigoModulo } from '@gesthor/catalogo';
import type { Fecha } from '@gesthor/dominio';
import type { SesionDeOperador } from '../../../../compartido/aplicacion/puertos/verificador-operador';

export interface HotelListado {
  readonly hotelId: string;
  readonly razonSocial: string;
  readonly registradoEn: Date;
  /** Solo las activas. */
  readonly sedes: readonly { readonly nombre: string }[];
}

/** Lo cumple el módulo de empresas: el más nuevo primero. */
export interface ListaDeHoteles {
  leer(
    sesion: SesionDeOperador,
    pagina: { readonly despuesDe: string | null; readonly cuantos: number },
  ): Promise<readonly HotelListado[] | 'sin-permiso'>;
}

export interface PlanDeCliente {
  readonly nombre: string;
  readonly estado: 'vigente' | 'vencido';
  readonly ultimoDia: Fecha;
}

/** Lo cumple el módulo de cobros. Un hotel sin plan no sale. */
export interface PlanesDeClientes {
  ejecutar(
    sesion: SesionDeOperador,
    hoteles: readonly string[],
  ): Promise<ReadonlyMap<string, PlanDeCliente> | 'sin-permiso'>;
}

/** Lo cumple el módulo de suscripciones: un renglón por sede y módulo activo. */
export interface ModulosDeClientes {
  ejecutar(
    sesion: SesionDeOperador,
    hoteles: readonly string[],
  ): Promise<ReadonlyMap<string, readonly { readonly modulo: CodigoModulo }[]> | 'sin-permiso'>;
}
