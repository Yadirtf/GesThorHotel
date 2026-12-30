/** Quién tiene la sesión abierta en esta pestaña. */
export interface Perfil {
  readonly nombre: string;
  readonly correo: string;
  readonly empresaId: string;
  /** Nombre del dispositivo compartido en el que está abierta (#203); null si no es compartido. */
  readonly dispositivo: string | null;
  /** Entró con PIN: casi todo le pide antes la contraseña (#66). */
  readonly conPin: boolean;
  /** Administra GesThorHotel: puede abrir la consola (#219). */
  readonly operador: boolean;
}

/** Alguien del turno que entra con PIN en este dispositivo. */
export interface PersonaConPin {
  readonly miembroId: string;
  readonly nombre: string;
}

/** El dispositivo compartido que se tiene delante y quiénes entran en él con PIN (#66). */
export interface DispositivoCompartido {
  readonly dispositivo: string;
  readonly sede: string;
  readonly personas: readonly PersonaConPin[];
}

/** Sesión activa: quién es y hasta cuándo vale su token de acceso (luego se renueva solo). */
export interface SesionActiva {
  readonly perfil: Perfil;
  readonly venceEn: Date;
}

export interface CredencialesEntrada {
  /** Correo, o usuario corto para el personal sin correo (ana.centro). */
  readonly identificador: string;
  readonly contrasena: string;
  /** Token de Turnstile: solo tras pasar el tope de intentos de esa cuenta (#153). */
  readonly verificacionHumana?: string;
  /** Con sesión ya abierta en un hotel, para seguir en el mismo. */
  readonly empresaId?: string;
}

/**
 * Qué sigue tras la contraseña (#62). Dueños, administradores y quien ya conectó su app dan además un código:
 * - codigo: el de su app (o uno de recuperación).
 * - inscribir: aún no conecta la app; se muestra el QR una sola vez y se confirma con el primer código.
 * El desafío es de un solo uso y vence en minutos: vive solo en memoria.
 */
export type PasoEntrada =
  | { readonly tipo: 'abierta'; readonly venceEn: Date }
  | { readonly tipo: 'codigo'; readonly desafio: string }
  | {
      readonly tipo: 'inscribir';
      readonly desafio: string;
      /** Para escribirlo a mano si no se puede escanear el QR. */
      readonly secreto: string;
      /** otpauth:// que se muestra como QR. */
      readonly uri: string;
    };

/** Lo que falta para entrar: dar el código o conectar la app. */
export type PasoPendiente = Exclude<PasoEntrada, { tipo: 'abierta' }>;

/** El código de la app del teléfono, o uno de recuperación si no tiene el teléfono. */
export type CodigoVerificacion =
  | { readonly tipo: 'app'; readonly codigo: string }
  | { readonly tipo: 'recuperacion'; readonly codigo: string };

/**
 * Por qué no se pudo entrar o seguir dentro. `bloqueada` y `sin-acceso` traen el mensaje de la API, que
 * dice cuánto esperar o qué hacer; los demás tienen texto propio en la pantalla.
 */
export type ErrorSesion =
  | { readonly tipo: 'credenciales' }
  | { readonly tipo: 'codigo-invalido' }
  | { readonly tipo: 'desafio-vencido' }
  | { readonly tipo: 'pin-incorrecto' }
  /** El PIN no sirve aquí por ahora: hay que entrar con la contraseña. */
  | { readonly tipo: 'pide-contrasena'; readonly mensaje: string }
  | { readonly tipo: 'bloqueada'; readonly mensaje: string }
  | { readonly tipo: 'sin-acceso'; readonly mensaje: string }
  | { readonly tipo: 'elegir-empresa' }
  | { readonly tipo: 'reintentar' }
  | { readonly tipo: 'verificacion' }
  | { readonly tipo: 'saturado' }
  | { readonly tipo: 'terminada' }
  | { readonly tipo: 'no-disponible' }
  | { readonly tipo: 'sin-conexion' }
  | { readonly tipo: 'inesperado' };

/** Solo esto termina la sesión; un fallo pasajero (sin red, 503, 500) se reintenta sin sacar a nadie. */
export const terminaLaSesion = ({ tipo }: ErrorSesion): boolean =>
  tipo === 'terminada' || tipo === 'sin-acceso';

const MARGEN_MS = 60_000;
const MINIMO_MS = 5_000;

/** Cuánto esperar para renovar: un minuto antes de que venza el token, y nunca menos de 5 segundos. */
export function esperaParaRenovar(venceEn: Date, ahora: Date): number {
  return Math.max(MINIMO_MS, venceEn.getTime() - ahora.getTime() - MARGEN_MS);
}
