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
import { ConsultarMisTareas } from '../aplicacion/consultar-mis-tareas';
import { MarcarTarea } from '../aplicacion/marcar-tarea';
import { respuestaError, tareaInexistente, valorDe } from './errores-limpieza-http';
import {
  type CuerpoMarcarTarea,
  esquemaMarcarTarea,
  esquemaMisTareas,
  type RespuestaMisTareas,
} from './esquemas-limpieza';

/** Las habitaciones que le tocan hoy a quien pregunta (#89), también con PIN. */
@ApiTags('limpieza')
@ApiErroresComunes()
@Requiere('limpieza.propias')
@Controller({ path: 'limpieza/mis-tareas', version: '1' })
export class MisTareasController {
  constructor(
    @Inject(ConsultarMisTareas) private readonly consultar: ConsultarMisTareas,
    @Inject(MarcarTarea) private readonly marcar: MarcarTarea,
  ) {}

  @Get()
  @PermitidoConPin()
  @SinContarUso()
  @LimitePorCuenta({ nombre: 'mis-tareas-ver', topes: [[60, MINUTO]] })
  @Header('Cache-Control', 'private, no-cache')
  @ApiOkResponse({ description: 'Solo las propias, en orden', standardSchema: esquemaMisTareas })
  async ver(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
  ): Promise<RespuestaMisTareas> {
    const { fecha, pisos, tareas } = await this.consultar.ejecutar(solicitante(sesion, acceso));
    return { fecha, pisos: [...pisos], tareas: [...tareas] };
  }

  @Put(':habitacionId/estado')
  @PermitidoConPin()
  @LimitePorCuenta({
    nombre: 'mis-tareas-marcar',
    topes: [
      [60, MINUTO],
      [600, HORA],
    ],
  })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBody({ schema: cuerpoOpenApi(esquemaMarcarTarea) })
  @ApiNoContentResponse({ description: 'Quedó así (o ya lo estaba)' })
  @ApiBadRequestResponse(respuestaError('Estado inválido'))
  @ApiNotFoundResponse(respuestaError('No está hoy en su lista'))
  @ApiConflictResponse(respuestaError('Cambió mientras tanto, o es de otro día'))
  async cambiar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('habitacionId') habitacionId: string,
    @Body(new CuerpoValidado(esquemaMarcarTarea)) cuerpo: CuerpoMarcarTarea,
  ): Promise<void> {
    const id = idDeRuta(habitacionId, tareaInexistente);
    valorDe(await this.marcar.ejecutar(solicitante(sesion, acceso), id, cuerpo));
  }
}
