import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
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
import { GestionarTemporadas } from '../aplicacion/gestionar-temporadas';
import type { CambiosPedidos } from '../dominio/politica-temporadas';
import { respuestaError, temporadaInexistente, valorDe } from './errores-tarifas-http';
import {
  aTemporada,
  type CuerpoCrearTemporada,
  type CuerpoEditarTemporada,
  esquemaCrearTemporada,
  esquemaEditarTemporada,
  esquemaTemporada,
  type RespuestaTemporada,
} from './esquemas-tarifas';

const idTemporada = (valor: string): string => idDeRuta(valor, temporadaInexistente);

/** Temporadas de la sede activa (#71): `desde` y `hasta` son noches, ambas incluidas. */
@ApiTags('tarifas')
@ApiErroresComunes()
@Requiere('tarifas.gestionar')
@Controller({ path: 'temporadas', version: '1' })
export class TemporadasController {
  constructor(@Inject(GestionarTemporadas) private readonly temporadas: GestionarTemporadas) {}

  @Post()
  @ApiBody({ schema: cuerpoOpenApi(esquemaCrearTemporada) })
  @ApiCreatedResponse({
    description: 'Temporada creada (o la misma, si se repite)',
    standardSchema: esquemaTemporada,
  })
  @ApiBadRequestResponse(
    respuestaError('Nombre, fechas, precios, tipos o estancia mínima inválidos'),
  )
  @ApiConflictResponse(
    respuestaError(
      'Se cruza con otra, tope alcanzado, id con otros datos o falta decir el precio por personas',
    ),
  )
  async crear(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Body(new CuerpoValidado(esquemaCrearTemporada)) cuerpo: CuerpoCrearTemporada,
  ): Promise<RespuestaTemporada> {
    return aTemporada(valorDe(await this.temporadas.crear(solicitante(sesion, acceso), cuerpo)));
  }

  @Patch(':temporadaId')
  @ApiBody({ schema: cuerpoOpenApi(esquemaEditarTemporada) })
  @ApiOkResponse({ description: 'La temporada como quedó', standardSchema: esquemaTemporada })
  @ApiBadRequestResponse(
    respuestaError('Nombre, fechas, precios, tipos o estancia mínima inválidos'),
  )
  @ApiNotFoundResponse(respuestaError('No es una temporada de la sede'))
  @ApiConflictResponse(respuestaError('Se cruza con otra o falta decir el precio por personas'))
  async editar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('temporadaId') temporadaId: string,
    @Body(new CuerpoValidado(esquemaEditarTemporada)) cuerpo: CuerpoEditarTemporada,
  ): Promise<RespuestaTemporada> {
    const id = idTemporada(temporadaId);
    const cambios = cuerpo as CambiosPedidos;
    return aTemporada(
      valorDe(await this.temporadas.editar(solicitante(sesion, acceso), id, cambios)),
    );
  }

  @Delete(':temporadaId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Eliminada: esas noches vuelven al precio base' })
  @ApiNotFoundResponse(respuestaError('No es una temporada de la sede'))
  async eliminar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('temporadaId') temporadaId: string,
  ): Promise<void> {
    valorDe(await this.temporadas.eliminar(solicitante(sesion, acceso), idTemporada(temporadaId)));
  }
}
