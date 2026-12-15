import type { ErroresCampos } from './formulario-registro';

/**
 * Por qué no se pudo registrar. `campos` marca el campo que hay que corregir (dato inválido o
 * NIT y correo ya registrados); los demás son del servicio y se muestran arriba del formulario.
 */
export type ErrorRegistro =
  | { readonly tipo: 'campos'; readonly campos: ErroresCampos }
  | { readonly tipo: 'cerrado' }
  | { readonly tipo: 'demasiados-intentos' }
  | { readonly tipo: 'verificacion' }
  | { readonly tipo: 'saturado' }
  | { readonly tipo: 'sin-conexion' }
  | { readonly tipo: 'inesperado' };

/** Lo que la pantalla confirma tras registrar: con qué correo entrar y qué hotel quedó creado. */
export interface RegistroCreado {
  readonly correo: string;
  readonly hotel: string;
}
