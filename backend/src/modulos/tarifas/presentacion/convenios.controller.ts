import { Body, Controller, Get, Header, Inject, Param, Put } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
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
import {
  HORA,
  LimitePorCuenta,
  MINUTO,
} from '../../../compartido/presentacion/seguridad/limite-por-cuenta';
import { idDeRuta, solicitante } from '../../../compartido/presentacion/seguridad/solicitud';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { GestionarConvenios } from '../aplicacion/gestionar-convenios';
import { companiaInexistente, respuestaError, valorDe } from './errores-tarifas-http';
import {
  aConvenio,
  type CuerpoCambiarConvenio,
  esquemaCambiarConvenio,
  esquemaConvenio,
  type RespuestaConvenio,
} from './esquemas-convenios';

const idCompania = (valor: string): string => idDeRuta(valor, companiaInexistente);

/** La tarifa de convenio de una empresa en la sede activa (#92). */
@ApiTags('tarifas')
@ApiErroresComunes()
@Requiere('tarifas.gestionar')
@Controller({ path: 'convenios', version: '1' })
export class ConveniosController {
  constructor(@Inject(GestionarConvenios) private readonly convenios: GestionarConvenios) {}

  @Get(':companiaId')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ description: 'La que tiene hoy en la sede', standardSchema: esquemaConvenio })
  @ApiNotFoundResponse(respuestaError('No es una empresa de este hotel'))
  async consultar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('companiaId') companiaId: string,
  ): Promise<RespuestaConvenio> {
    const quien = solicitante(sesion, acceso);
    return aConvenio(valorDe(await this.convenios.consultar(quien, idCompania(companiaId))));
  }

  @Put(':companiaId')
  // Cada cambio deja un hecho en la actividad.
  @LimitePorCuenta({
    nombre: 'convenios-cambiar',
    topes: [
      [60, MINUTO],
      [300, HORA],
    ],
  })
  @ApiBody({ schema: cuerpoOpenApi(esquemaCambiarConvenio) })
  @ApiOkResponse({
    description: 'Como quedó. Lo ya reservado no cambia',
    standardSchema: esquemaConvenio,
  })
  @ApiBadRequestResponse(respuestaError('Tarifa inválida'))
  @ApiNotFoundResponse(respuestaError('No es una empresa de este hotel, o está archivada'))
  @ApiConflictResponse(respuestaError('No es una tarifa de convenio activa de la sede'))
  async cambiar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('companiaId') companiaId: string,
    @Body(new CuerpoValidado(esquemaCambiarConvenio)) { planId }: CuerpoCambiarConvenio,
  ): Promise<RespuestaConvenio> {
    const quien = solicitante(sesion, acceso);
    return aConvenio(valorDe(await this.convenios.cambiar(quien, idCompania(companiaId), planId)));
  }
}
