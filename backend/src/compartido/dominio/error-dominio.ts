/** Error esperable del negocio: tiene un código estable y un mensaje para humanos. */
export interface ErrorDominio {
  readonly codigo: string;
  readonly mensaje: string;
}

export const errorDominio = (codigo: string, mensaje: string): ErrorDominio => ({
  codigo,
  mensaje,
});
