/** Cómo se autenticó la persona (`amr` del token). #59 solo emite contraseña; #62 y el PIN agregan los otros. */
export type MetodoAcceso = 'pwd' | 'otp' | 'pin';

/** Lo que dice el token: además, el acceso de soporte de un operador (#118), que no es una sesión de la base. */
export type MetodoToken = MetodoAcceso | 'soporte';

/** Lo que dice un token de acceso válido. No lleva roles ni sedes: se leen en cada petición (ADR-0012). */
export interface ReclamosAcceso {
  readonly cuentaId: string;
  readonly empresaId: string;
  /** Con `soporte`, el id del acceso, y `empresaId` es el hotel que se mira. */
  readonly sesionId: string;
  readonly metodo: MetodoToken;
  /** Cuántas veces se había renovado la sesión al emitirlo (#282). Falta en el token con el que se entra. */
  readonly rotacion?: number;
}

/** Token de acceso firmado y cuándo vence. Vive solo en la memoria del navegador. */
export interface TokenAcceso {
  readonly token: string;
  readonly venceEn: Date;
}

export const DURACION_TOKEN_MS = 10 * 60_000;
