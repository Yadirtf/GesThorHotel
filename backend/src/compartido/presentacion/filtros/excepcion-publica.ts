import { HttpException } from '@nestjs/common';

export interface DetalleErrorPublico {
  /** Código estable del error (p. ej. registro.nit_registrado). */
  readonly codigo?: string;
  /** Mensaje por campo del cuerpo, para marcarlo en el formulario. */
  readonly campos?: Readonly<Record<string, string>>;
}

/**
 * Excepción HTTP cuyo mensaje es seguro para mostrar al usuario.
 * Las demás excepciones HTTP (del framework o de librerías) responden con un mensaje genérico por estado.
 */
export class ExcepcionPublica extends HttpException {
  readonly detalle: DetalleErrorPublico;

  constructor(estado: number, mensaje: string, detalle: DetalleErrorPublico = {}) {
    super(mensaje, estado);
    this.detalle = detalle;
  }
}
