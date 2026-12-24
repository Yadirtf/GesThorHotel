import type { Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { EventoDominio } from '../../../../compartido/dominio/evento-dominio';
import type { ErrorReserva } from '../../dominio/errores-reserva';
import type { Firma } from '../../dominio/firma';
import type { HojaDeLlegada } from '../../dominio/hoja-de-llegada';
import type { ReservaQueLlega } from './llegadas';

export interface ContenidoFirmado {
  readonly hoja: HojaDeLlegada;
  readonly firma: Firma;
}
/** De quién es: cifrada para una llegada, no se abre en otra. */
export interface AtaduraDeFirma {
  readonly empresaId: string;
  readonly sedeId: string;
  readonly llegadaId: string;
  readonly huespedId: string;
}
export interface FirmaCifrada {
  readonly cifrado: Uint8Array;
  readonly llave: string;
}

/** Cifra la hoja con su firma (ADR-0032). */
export interface ProtectorFirmas {
  proteger(contenido: ContenidoFirmado, de: AtaduraDeFirma): FirmaCifrada;
  /** null si la llave ya no existe o el contenido fue alterado. */
  descubrir(cifrada: FirmaCifrada, de: AtaduraDeFirma): ContenidoFirmado | null;
  /** De lo que se muestra: al firmar se compara, no se guarda. */
  huella(hoja: HojaDeLlegada): string;
}
/** null sin CLAVE_DATOS_HUESPEDES en producción: entonces no se firma ni se ven firmas. */
export const PROTECTOR_FIRMAS = Symbol('ProtectorFirmas');

/** De qué reserva y de quién es, también si esa llegada se deshizo. */
export interface ConstanciaDeFirma {
  readonly reservaId: string;
  readonly huespedId: string;
  readonly registradaEn: Date;
}
export interface FirmaGuardada extends FirmaCifrada, ConstanciaDeFirma {}

/** Quien se aloja, y si lo que autorizó incluye guardar su firma. */
export interface QuienFirma {
  readonly nombre: string;
  readonly autoriza: boolean;
  readonly cubreFirma: boolean;
  readonly numeroAutorizacion: number;
}

export interface LecturaDeFirma {
  deReserva(reservaId: string): Promise<ReservaQueLlega | null>;
  /** Si ya se firmó, sin traer lo firmado. */
  firmada(llegadaId: string): Promise<ConstanciaDeFirma | null>;
  /** Al escribir, nadie cambia su nombre ni su permiso hasta terminar. */
  quien(huespedId: string): Promise<QuienFirma | null>;
  /** El nombre de la sede y el número de esa habitación, también si está inactiva. */
  lugar(habitacionId: string): Promise<{ readonly sede: string; readonly habitacion: string }>;
}
/** Para ver lo firmado y dejar constancia. */
export interface VistaDeFirma extends LecturaDeFirma {
  firma(llegadaId: string): Promise<FirmaGuardada | null>;
  registrar(evento: EventoDominio): Promise<void>;
}
/** Dentro de la transacción que tiene el turno de reservas de la sede. */
export interface EscrituraDeFirma extends VistaDeFirma {
  guardar(llegadaId: string, autorizacion: number, cifrada: FirmaCifrada): Promise<Date>;
}

/** Dónde se guardan las firmas de llegada (#98). */
export interface RepositorioFirmas {
  leer<T>(contexto: ContextoEmpresa, trabajo: (l: LecturaDeFirma) => Promise<T>): Promise<T>;
  /** Sin el turno de la sede: ver una firma no hace esperar a las ventas. */
  constatar<T>(
    contexto: ContextoEmpresa,
    trabajo: (v: VistaDeFirma) => Promise<Resultado<T, ErrorReserva>>,
  ): Promise<Resultado<T, ErrorReserva>>;
  cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (c: EscrituraDeFirma) => Promise<Resultado<T, ErrorReserva>>,
  ): Promise<Resultado<T, ErrorReserva>>;
}
export const REPOSITORIO_FIRMAS = Symbol('RepositorioFirmas');
