/**
 * Error esperable del negocio: un código estable (para lógica y pruebas) y un mensaje
 * legible en español (para mostrar o registrar sin datos sensibles).
 */
export interface ErrorDominio<C extends string = string> {
  readonly codigo: C;
  readonly mensaje: string;
}

export const errorDominio = <C extends string>(codigo: C, mensaje: string): ErrorDominio<C> => ({
  codigo,
  mensaje,
});
