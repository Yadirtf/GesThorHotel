import type { CodigoModulo } from '@gesthor/catalogo';
import type { ErrorDominio, Nit, Resultado } from '@gesthor/dominio';
import type { SesionDeOperador } from '../../../../compartido/aplicacion/puertos/verificador-operador';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';

export interface HotelEncontrado {
  readonly empresaId: string;
  readonly razonSocial: string;
  /** Solo las activas. */
  readonly sedes: readonly { readonly sedeId: string; readonly nombre: string }[];
}

/** Lo cumple el módulo de empresas. */
export interface BuscadorDeHoteles {
  porNit(sesion: SesionDeOperador, nit: Nit): Promise<HotelEncontrado | null | 'sin-permiso'>;
}

/** Un módulo que la sede tiene o tuvo. */
export interface ModuloDeSede {
  readonly sedeId: string;
  readonly modulo: CodigoModulo;
  readonly estado: 'activo' | 'solo-lectura';
  readonly origen: 'suscripcion' | 'prueba' | 'regalo';
  /** null: no vence. */
  readonly venceEn: Date | null;
}

export interface Cortesia {
  readonly modulos: readonly CodigoModulo[];
  readonly origen: 'prueba' | 'regalo';
  readonly motivo: string;
  readonly dias: number;
  readonly solicitudId: string;
}

/** Lo cumple el módulo de suscripciones. */
export interface LectorDeModulos {
  /** Como quedan ahora o, si es después, en `noAntesDe`. */
  ejecutar(contexto: ContextoEmpresa, noAntesDe?: Date): Promise<readonly ModuloDeSede[]>;
}

/** Lo cumple el módulo de suscripciones, que decide si se puede dar y por qué no. */
export interface DadorDeCortesias {
  ejecutar(
    contexto: ContextoEmpresa,
    cortesia: Cortesia,
  ): Promise<Resultado<readonly { readonly desde: Date }[], ErrorDominio>>;
}
