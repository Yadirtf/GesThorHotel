import type { ErrorDominio, Resultado } from '@gesthor/dominio';

export interface DatosDueno {
  readonly correo: string;
  readonly nombre: string;
  readonly contrasena: string;
}

/** Cuenta lista para guardar: la contraseña ya es un hash Argon2id. */
export interface CuentaDueno {
  readonly correo: string;
  readonly nombre: string;
  readonly hash: string;
}

export type ErrorDueno = ErrorDominio<
  | 'correo.invalido'
  | 'nombre.invalido'
  | 'contrasena.corta'
  | 'contrasena.larga'
  | 'contrasena.comun'
  | 'contrasena.igual_al_correo'
>;

/**
 * Lo que el registro necesita de identidad: validar los datos del dueño y dejar la contraseña en hash.
 * La composición del módulo lo conecta con PrepararCuenta de identidad (ADR-0012).
 */
export interface PreparadorCuenta {
  ejecutar(datos: DatosDueno): Promise<Resultado<CuentaDueno, ErrorDueno>>;
}
