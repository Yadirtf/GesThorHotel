import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Inject,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { resumirError } from '../../aplicacion/observabilidad/sanear-mensaje';
import {
  REPORTADOR_ERRORES,
  type ReportadorErrores,
} from '../../aplicacion/puertos/reportador-errores';
import type { CuerpoErrorApi } from '../contrato/esquema-error-api';
import { ExcepcionPublica } from './excepcion-publica';
import { MENSAJE_ERROR_INTERNO, mensajePorEstado } from './mensajes-por-estado';

/** El cuerpo sale del esquema documentado en openapi.json: no pueden divergir. */
type CuerpoError = CuerpoErrorApi;

/**
 * Convierte cualquier excepción en una respuesta JSON uniforme.
 * Solo los mensajes de ExcepcionPublica llegan al cliente; el resto usa un texto genérico por estado.
 * Los errores no controlados se registran completos y se reportan; nunca se envían trazas ni SQL.
 */
@Catch()
export class FiltroErrores implements ExceptionFilter {
  private readonly registro = new Logger(FiltroErrores.name);

  constructor(@Inject(REPORTADOR_ERRORES) private readonly reportador: ReportadorErrores) {}

  catch(excepcion: unknown, host: ArgumentsHost): void {
    const respuesta = host.switchToHttp().getResponse<Response>();
    const cuerpo = this.construirCuerpo(excepcion);
    respuesta.status(cuerpo.estado).json(cuerpo);
  }

  private construirCuerpo(excepcion: unknown): CuerpoError {
    if (excepcion instanceof ExcepcionPublica) {
      const { codigo, campos } = excepcion.detalle;
      return {
        estado: excepcion.getStatus(),
        mensaje: excepcion.message,
        ...(codigo === undefined ? {} : { codigo }),
        ...(campos === undefined ? {} : { campos: { ...campos } }),
      };
    }
    if (excepcion instanceof HttpException) {
      const estado = excepcion.getStatus();
      return { estado, mensaje: mensajePorEstado(estado) };
    }
    this.registro.error(resumirError(excepcion));
    this.reportador.reportarError(excepcion);
    return { estado: HttpStatus.INTERNAL_SERVER_ERROR, mensaje: MENSAJE_ERROR_INTERNO };
  }
}
