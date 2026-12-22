import type { Resultado } from '@gesthor/dominio';
import type { SecretoCifrado } from './totp';

/** 'verificar': ya conectó su app. 'inscribir': debe conectarla ahora para poder entrar. */
export type TipoDesafio = 'verificar' | 'inscribir';

export interface DesafioCreado {
  readonly tipo: TipoDesafio;
  readonly empresaId: string;
  readonly venceEn: Date;
}

/** Lo que se necesita para comprobar un código, tras contar el intento. */
export interface IntentoDesafio {
  readonly cuentaId: string;
  readonly secreto: SecretoCifrado;
  readonly ultimoPaso: number | null;
  /** El freno de la cuenta; si sigue cerrado, el intento no se contó y no se comprueba nada. */
  readonly bloqueadoHasta: Date | null;
}

/** Datos de la sesión que se abre al dar el código. El desafío y el refresh viajan como su SHA-256. */
export interface SesionPorCodigo {
  readonly desafio: string;
  readonly refresh: string;
  readonly ip: string;
  readonly agente: string;
  /** Cookie del dispositivo compartido (#203): la sesión queda atada a él. */
  readonly dispositivo: string | null;
}

/** Sesión abierta con código; sin sesionId si la cuenta perdió el acceso a la empresa entre tanto. */
export interface SesionConCodigo {
  readonly sesionId: string | null;
  readonly empresaId: string;
}

/** Segundo factor en la base (plataforma.segundos_factores y desafios_acceso, migración 0012). */
export interface RepositorioSegundoFactor {
  crearDesafio(datos: {
    readonly cuentaId: string;
    readonly empresaId: string | null;
    readonly desafio: string;
    /** Secreto nuevo por si hay que inscribir; si ya tiene app se descarta. */
    readonly secretoNuevo: SecretoCifrado;
  }): Promise<Resultado<DesafioCreado, 'sin-acceso' | 'elegir-empresa'>>;
  /** Cuenta un intento (5 por desafío). null si el desafío no existe, venció, se usó o se agotó. */
  contarIntento(desafio: string, tipo: TipoDesafio): Promise<IntentoDesafio | null>;
  /** Un código fallado al verificar; devuelve hasta cuándo queda frenada la cuenta. */
  registrarFallo(desafio: string): Promise<Date | null>;
  /** null si el secreto cambió, el paso ya se usó o el freno está cerrado. */
  consumir(
    datos: SesionPorCodigo & { readonly secreto: SecretoCifrado; readonly paso: number },
  ): Promise<SesionConCodigo | null>;
  /** null si el código no es uno sin usar de la cuenta. */
  usarCodigoRecuperacion(
    datos: SesionPorCodigo & { readonly cuentaId: string; readonly codigo: string },
  ): Promise<(SesionConCodigo & { readonly restantes: number }) | null>;
  /** Guarda el secreto y los códigos. 'ya-activo' si otra petición se adelantó; null si el desafío no sirve. */
  activar(
    datos: SesionPorCodigo & {
      readonly cuentaId: string;
      readonly secreto: SecretoCifrado;
      readonly paso: number;
      readonly codigos: readonly string[];
    },
  ): Promise<SesionConCodigo | 'ya-activo' | null>;
}
