/** Cómo se autenticó la persona (`amr` del token). #59 solo emite contraseña; #62 y el PIN agregan los otros. */
export type MetodoAcceso = 'pwd' | 'otp' | 'pin';

/** Lo que dice un token de acceso válido. No lleva roles ni sedes: se leen en cada petición (ADR-0012). */
export interface ReclamosAcceso {
  readonly cuentaId: string;
  readonly empresaId: string;
  readonly sesionId: string;
  readonly metodo: MetodoAcceso;
  /** Cuántas veces se había renovado la sesión al emitirlo (#282). Falta en el token con el que se entra. */
  readonly rotacion?: number;
}

/** Token de acceso firmado y cuándo vence. Vive solo en la memoria del navegador. */
export interface TokenAcceso {
  readonly token: string;
  readonly venceEn: Date;
}

export const DURACION_TOKEN_MS = 10 * 60_000;
