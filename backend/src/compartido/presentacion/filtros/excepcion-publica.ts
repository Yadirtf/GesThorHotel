import { HttpException } from '@nestjs/common';

/**
 * Excepción HTTP cuyo mensaje es seguro para mostrar al usuario.
 * Las demás excepciones HTTP (del framework o de librerías) responden con un mensaje genérico por estado.
 */
export class ExcepcionPublica extends HttpException {
  constructor(estado: number, mensaje: string) {
    super(mensaje, estado);
  }
}
