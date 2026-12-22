import type { Resultado } from '@gesthor/dominio';

import type {
  CodigoVerificacion,
  CredencialesEntrada,
  ErrorSesion,
  PasoEntrada,
  Perfil,
} from '../../dominio/sesion';

/** Sesión abierta con código: cuándo vence el token y, tras un código de recuperación, cuántos le quedan. */
export interface SesionConCodigo {
  readonly venceEn: Date;
  readonly codigosRestantes: number | null;
}

/** App conectada: cuándo vence el token y los códigos de recuperación, que se ven esta única vez. */
export interface SegundoFactorActivado {
  readonly venceEn: Date;
  readonly codigosRecuperacion: readonly string[];
}

/** Lo que la sesión pide a la API. El adaptador guarda el token de acceso donde el cliente HTTP lo lee. */
export interface ServicioSesion {
  /** Abre la sesión, o devuelve el paso del código si la cuenta debe darlo (#62). */
  readonly entrar: (
    credenciales: CredencialesEntrada,
  ) => Promise<Resultado<PasoEntrada, ErrorSesion>>;
  readonly verificarCodigo: (
    desafio: string,
    codigo: CodigoVerificacion,
  ) => Promise<Resultado<SesionConCodigo, ErrorSesion>>;
  readonly activarSegundoFactor: (
    desafio: string,
    codigo: string,
  ) => Promise<Resultado<SegundoFactorActivado, ErrorSesion>>;
  /** Cambia el refresh de la cookie por un token nuevo. */
  readonly renovar: () => Promise<Resultado<Date, ErrorSesion>>;
  readonly perfil: () => Promise<Resultado<Perfil, ErrorSesion>>;
  /** Cierra la sesión en el servidor. Si la API no lo confirma, falla y la sesión sigue abierta. */
  readonly cerrar: () => Promise<Resultado<void, ErrorSesion>>;
  /** Olvida la sesión en esta pestaña, sin decirle nada a la API. */
  readonly olvidar: () => void;
}
