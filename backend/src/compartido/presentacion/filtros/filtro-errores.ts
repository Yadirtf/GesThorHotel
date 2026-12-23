import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Inject,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ServicioSaturado } from '../../aplicacion/concurrencia/servicio-saturado';
import { resumirError } from '../../aplicacion/observabilidad/sanear-mensaje';
import {
  REPORTADOR_ERRORES,
  type ReportadorErrores,
} from '../../aplicacion/puertos/reportador-errores';
import type { CuerpoErrorApi } from '../contrato/esquema-error-api';
import { ExcepcionPublica } from './excepcion-publica';
import { esEscrituraEnSoloLectura, moduloEnSoloLectura } from './modulo-solo-lectura';
import { MENSAJE_ERROR_INTERNO, mensajePorEstado } from './mensajes-por-estado';

/** El cuerpo sale del esquema documentado en openapi.json: no pueden divergir. */
type CuerpoError = CuerpoErrorApi;

const MENSAJE_SATURADO =
  'Hay muchas personas usando el sistema a la vez. Intenta de nuevo en unos segundos.';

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
    if (excepcion instanceof ServicioSaturado) {
      respuesta.setHeader('Retry-After', String(excepcion.segundosReintento));
    }
    // La ruta pudo pedir caché para su respuesta buena: un tropiezo no se queda guardado.
    respuesta.setHeader('Cache-Control', 'no-store');
    const cuerpo = this.construirCuerpo(this.traducir(excepcion, host));
    respuesta.status(cuerpo.estado).json(cuerpo);
  }

  /**
   * Una ruta de lectura que intentó escribir con el módulo apagado: el hotel recibe el 403 del módulo, pero es un
   * defecto nuestro (no puede ver lo suyo), así que se registra y se reporta.
   */
  private traducir(excepcion: unknown, host: ArgumentsHost): unknown {
    const peticion = host.switchToHttp().getRequest<Request>();
    if (!esEscrituraEnSoloLectura(excepcion, peticion)) return excepcion;
    this.registro.error(resumirError(excepcion));
    this.reportador.reportarError(excepcion);
    return moduloEnSoloLectura();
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
    if (excepcion instanceof ServicioSaturado) {
      // Esperable bajo carga: no es un error de código, así que no se reporta a Sentry.
      return {
        estado: HttpStatus.SERVICE_UNAVAILABLE,
        mensaje: MENSAJE_SATURADO,
        codigo: 'servicio.saturado',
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
