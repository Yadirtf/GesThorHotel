import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';

interface CuerpoError {
  readonly estado: number;
  readonly mensaje: string;
}

/**
 * Convierte cualquier excepción en una respuesta JSON uniforme.
 * Los errores no controlados se registran completos pero al cliente solo le llega un mensaje genérico:
 * nunca se filtran trazas, consultas SQL ni detalles internos.
 */
@Catch()
export class FiltroErrores implements ExceptionFilter {
  private readonly registro = new Logger(FiltroErrores.name);

  catch(excepcion: unknown, host: ArgumentsHost): void {
    const respuesta = host.switchToHttp().getResponse<Response>();
    const cuerpo = this.construirCuerpo(excepcion);
    respuesta.status(cuerpo.estado).json(cuerpo);
  }

  private construirCuerpo(excepcion: unknown): CuerpoError {
    if (excepcion instanceof HttpException) {
      return { estado: excepcion.getStatus(), mensaje: excepcion.message };
    }
    this.registro.error(excepcion instanceof Error ? excepcion.stack : 'Error desconocido');
    return {
      estado: HttpStatus.INTERNAL_SERVER_ERROR,
      mensaje: 'Ocurrió un error inesperado. Ya quedó registrado.',
    };
  }
}
