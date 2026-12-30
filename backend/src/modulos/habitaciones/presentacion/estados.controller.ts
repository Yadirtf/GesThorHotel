import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Put,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { AccesoDePeticion } from '../../../compartido/dominio/acceso';
import { cuerpoOpenApi } from '../../../compartido/presentacion/contrato/cuerpo-openapi';
import { ApiErroresComunes } from '../../../compartido/presentacion/contrato/errores-comunes.decorador';
import {
  AccesoActual,
  PermitidoConPin,
  Requiere,
  PermitidoASoporte,
} from '../../../compartido/presentacion/seguridad/autorizacion.decorador';
import {
  type SesionDePeticion,
  SesionActual,
} from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import {
  HORA,
  LimitePorCuenta,
  MINUTO,
} from '../../../compartido/presentacion/seguridad/limite-por-cuenta';
import { SinContarUso } from '../../../compartido/presentacion/seguridad/sin-contar-uso.decorador';
import { idDeRuta, solicitante } from '../../../compartido/presentacion/seguridad/solicitud';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { CambiarEstadoDelDia } from '../aplicacion/cambiar-estado-del-dia';
import { ConsultarEstados } from '../aplicacion/consultar-estados';
import { inexistente, respuestaError, valorDe } from './errores-inventario-http';
import {
  type CuerpoCambiarEstado,
  esquemaCambiarEstado,
  esquemaTablero,
  type RespuestaTablero,
} from './esquemas-estados';

/** El estado del día de las habitaciones de la sede activa (#81): lo lleva el turno, también con PIN. */
@ApiTags('habitaciones')
@ApiErroresComunes()
@Requiere('estados.gestionar')
@Controller({ path: 'habitaciones', version: '1' })
export class EstadosController {
  constructor(
    @Inject(ConsultarEstados) private readonly consultar: ConsultarEstados,
    @Inject(CambiarEstadoDelDia) private readonly cambiar: CambiarEstadoDelDia,
  ) {}

  @PermitidoASoporte()
  @Get('estados')
  @PermitidoConPin()
  @SinContarUso()
  @LimitePorCuenta({ nombre: 'estados-ver', topes: [[60, MINUTO]] })
  // El navegador la guarda y siempre pregunta si cambió: sin cambios, 304 y nada que descargar.
  @Header('Cache-Control', 'private, no-cache')
  @ApiOkResponse({
    description: 'Pisos y habitaciones activas con su estado, en orden',
    standardSchema: esquemaTablero,
  })
  async tablero(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
  ): Promise<RespuestaTablero> {
    const { pisos, habitaciones } = await this.consultar.ejecutar(solicitante(sesion, acceso));
    return { pisos: [...pisos], habitaciones: [...habitaciones] };
  }

  @Put(':habitacionId/estado')
  @PermitidoConPin()
  @LimitePorCuenta({
    nombre: 'estados-cambiar',
    topes: [
      [60, MINUTO],
      [600, HORA],
    ],
  })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBody({ schema: cuerpoOpenApi(esquemaCambiarEstado) })
  @ApiNoContentResponse({ description: 'Quedó así (o ya lo estaba)' })
  @ApiBadRequestResponse(respuestaError('Estado inválido'))
  @ApiNotFoundResponse(respuestaError('No es una habitación de la sede'))
  @ApiConflictResponse(respuestaError('Otra persona la cambió, o está fuera del inventario'))
  async marcar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('habitacionId') habitacionId: string,
    @Body(new CuerpoValidado(esquemaCambiarEstado)) cuerpo: CuerpoCambiarEstado,
  ): Promise<void> {
    const id = idDeRuta(habitacionId, inexistente('habitacion.no_encontrada'));
    valorDe(await this.cambiar.ejecutar(solicitante(sesion, acceso), id, cuerpo));
  }
}
