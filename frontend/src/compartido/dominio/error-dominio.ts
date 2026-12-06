/**
 * Error de negocio con un código estable (para lógica y pruebas) y un mensaje
 * legible en español (para mostrar o registrar sin datos sensibles).
 */
export interface ErrorDominio<C extends string = string> {
  readonly codigo: C;
  readonly mensaje: string;
}

export function crearErrorDominio<C extends string>(codigo: C, mensaje: string): ErrorDominio<C> {
  return { codigo, mensaje };
}
