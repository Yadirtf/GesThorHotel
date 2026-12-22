import { Controller, Get, Header, HttpStatus, Inject, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { AccesoDePeticion } from '../../../compartido/dominio/acceso';
import { GRUPOS_EVENTO } from '../../../compartido/dominio/tipos-evento';
import { ApiErroresComunes } from '../../../compartido/presentacion/contrato/errores-comunes.decorador';
import { esquemaErrorApi } from '../../../compartido/presentacion/contrato/esquema-error-api';
import { ExcepcionPublica } from '../../../compartido/presentacion/filtros/excepcion-publica';
import {
  AccesoActual,
  Requiere,
} from '../../../compartido/presentacion/seguridad/autorizacion.decorador';
import {
  type SesionDePeticion,
  SesionActual,
} from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import {
  LimitePorCuenta,
  MINUTO,
} from '../../../compartido/presentacion/seguridad/limite-por-cuenta';
import { solicitante } from '../../../compartido/presentacion/seguridad/solicitud';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { ConsultarActividad } from '../aplicacion/consultar-actividad';
import {
  aRespuesta,
  type ConsultaActividad,
  esquemaActividad,
  esquemaConsulta,
  type RespuestaActividad,
} from './esquemas-auditoria';

/** Quién hizo qué en el hotel (#67): solo el dueño, y solo para leer. No hay ruta que lo cambie. */
@ApiTags('auditoria')
@ApiErroresComunes()
@Requiere('auditoria.ver')
@Controller({ path: 'auditoria', version: '1' })
export class AuditoriaController {
  constructor(@Inject(ConsultarActividad) private readonly actividad: ConsultarActividad) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'auditoria', topes: [[60, MINUTO]] })
  @ApiQuery({ name: 'desde', type: String, description: 'Primer día, AAAA-MM-DD, en Colombia' })
  @ApiQuery({ name: 'hasta', type: String, description: 'Último día, incluido. Hasta 92 días' })
  @ApiQuery({ name: 'miembroId', type: String, required: false, description: 'Quién lo hizo' })
  @ApiQuery({ name: 'grupo', enum: GRUPOS_EVENTO, required: false })
  @ApiQuery({ name: 'cursor', type: String, required: false, description: 'El `siguiente` previo' })
  @ApiOkResponse({
    description: 'Los hechos de esos días, del más reciente al más antiguo, de 50 en 50',
    standardSchema: esquemaActividad,
  })
  @ApiBadRequestResponse({ description: 'Filtros inválidos', standardSchema: esquemaErrorApi })
  async consultar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Query(new CuerpoValidado(esquemaConsulta))
    { desde, hasta, miembroId, grupo, cursor }: ConsultaActividad,
  ): Promise<RespuestaActividad> {
    const pagina = await this.actividad.ejecutar(solicitante(sesion, acceso), {
      desde,
      hasta,
      miembroId: miembroId ?? null,
      grupo: grupo ?? null,
      despuesDe: cursor ?? null,
    });
    if (pagina.ok) return aRespuesta(pagina.valor);
    const { codigo, mensaje } = pagina.error;
    throw new ExcepcionPublica(HttpStatus.BAD_REQUEST, mensaje, {
      codigo,
      campos: { hasta: mensaje },
    });
  }
}
