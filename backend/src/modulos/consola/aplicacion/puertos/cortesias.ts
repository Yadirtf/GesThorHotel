import type { CodigoModulo } from '@gesthor/catalogo';
import type { ErrorDominio, Nit, Resultado } from '@gesthor/dominio';
import type { SesionDeOperador } from '../../../../compartido/aplicacion/puertos/verificador-operador';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';

export interface HotelEncontrado {
  readonly hotelId: string;
  readonly nit: string;
  readonly razonSocial: string;
  readonly registradoEn: Date;
  /** Solo las activas. */
  readonly sedes: readonly { readonly sedeId: string; readonly nombre: string }[];
}

/** Lo cumple el módulo de empresas. */
export interface BuscadorDeHoteles {
  porNit(sesion: SesionDeOperador, nit: Nit): Promise<HotelEncontrado | null | 'sin-permiso'>;
  porId(sesion: SesionDeOperador, hotelId: string): Promise<HotelEncontrado | null | 'sin-permiso'>;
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

export interface Retiro {
  /** Con el vencimiento que se vio al decidirlo. */
  readonly modulos: readonly { readonly modulo: CodigoModulo; readonly venceEn: Date }[];
  readonly motivo: string;
}

/** Lo cumple el módulo de suscripciones: nunca retira lo pagado. */
export interface RetiradorDeCortesias {
  ejecutar(
    contexto: ContextoEmpresa,
    retiro: Retiro,
  ): Promise<Resultado<readonly { readonly desde: Date }[], ErrorDominio>>;
}

/** Lo que se dio o se retiró en una sede, con su motivo. */
export interface CambioDeModulo extends Omit<ModuloDeSede, 'estado'> {
  readonly tipo: 'otorgar' | 'revocar';
  /** null: lo encendió un pago. */
  readonly motivo: string | null;
  readonly registradoEn: Date;
}

/** Lo cumple el módulo de suscripciones: primero el más nuevo. */
export interface HistorialDeModulos {
  ultimos(contexto: ContextoEmpresa, cuantos: number): Promise<readonly CambioDeModulo[]>;
}

/** Lo cumple el módulo de suscripciones, que decide si se puede dar y por qué no. */
export interface DadorDeCortesias {
  ejecutar(
    contexto: ContextoEmpresa,
    cortesia: Cortesia,
  ): Promise<Resultado<readonly { readonly desde: Date }[], ErrorDominio>>;
}
