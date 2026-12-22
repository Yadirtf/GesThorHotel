import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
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
  Requiere,
} from '../../../compartido/presentacion/seguridad/autorizacion.decorador';
import {
  type SesionDePeticion,
  SesionActual,
} from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import { idDeRuta, solicitante } from '../../../compartido/presentacion/seguridad/solicitud';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { GestionarPisos } from '../aplicacion/gestionar-pisos';
import { inexistente, respuestaError, valorDe } from './errores-inventario-http';
import {
  type CuerpoEditarPiso,
  esquemaEditarPiso,
  esquemaPiso,
  type RespuestaPiso,
} from './esquemas-inventario';

const idPiso = (valor: string): string => idDeRuta(valor, inexistente('piso.no_encontrado'));

/** Pisos de la sede activa (#65). Se crean con sus primeras habitaciones: POST /habitaciones. */
@ApiTags('habitaciones')
@ApiErroresComunes()
@Requiere('habitaciones.gestionar')
@Controller({ path: 'pisos', version: '1' })
export class PisosController {
  constructor(@Inject(GestionarPisos) private readonly pisos: GestionarPisos) {}

  @Patch(':pisoId')
  @ApiBody({ schema: cuerpoOpenApi(esquemaEditarPiso) })
  @ApiOkResponse({ description: 'El piso como quedó', standardSchema: esquemaPiso })
  @ApiBadRequestResponse(respuestaError('Nombre inválido'))
  @ApiNotFoundResponse(respuestaError('No es un piso de la sede'))
  @ApiConflictResponse(respuestaError('Nombre repetido'))
  async editar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('pisoId') pisoId: string,
    @Body(new CuerpoValidado(esquemaEditarPiso)) { nombre }: CuerpoEditarPiso,
  ): Promise<RespuestaPiso> {
    return valorDe(await this.pisos.renombrar(solicitante(sesion, acceso), idPiso(pisoId), nombre));
  }

  @Delete(':pisoId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Eliminado' })
  @ApiNotFoundResponse(respuestaError('No es un piso de la sede'))
  @ApiConflictResponse(respuestaError('Tiene habitaciones'))
  async eliminar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('pisoId') pisoId: string,
  ): Promise<void> {
    valorDe(await this.pisos.eliminar(solicitante(sesion, acceso), idPiso(pisoId)));
  }
}
