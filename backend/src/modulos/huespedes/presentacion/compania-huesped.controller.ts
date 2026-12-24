import { Body, Controller, Header, Inject, Param, Put } from '@nestjs/common';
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
import { AsociarCompania } from '../aplicacion/asociar-compania';
import { FichaHuesped } from '../aplicacion/ficha-huesped';
import { huespedInexistente, respuestaError, valorDe } from './errores-huespedes-http';
import {
  aHuesped,
  type CuerpoAsociar,
  esquemaAsociar,
  esquemaHuesped,
  type RespuestaHuesped,
} from './esquemas-ficha';

/** Por cuál empresa o agencia viene un huésped (#92). No se abre con PIN. */
@ApiTags('huespedes')
@ApiErroresComunes()
@Requiere('huespedes.gestionar')
@Controller({ path: 'huespedes/:huespedId/compania', version: '1' })
export class CompaniaHuespedController {
  constructor(
    @Inject(AsociarCompania) private readonly asociar: AsociarCompania,
    @Inject(FichaHuesped) private readonly fichas: FichaHuesped,
  ) {}

  @Put()
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({
    nombre: 'huespedes-asociar',
    topes: [
      [60, MINUTO],
      [300, HORA],
    ],
  })
  @ApiBody({ schema: cuerpoOpenApi(esquemaAsociar) })
  @ApiOkResponse({ description: 'La ficha con su empresa', standardSchema: esquemaHuesped })
  @ApiBadRequestResponse(respuestaError('Datos inválidos'))
  @ApiNotFoundResponse(respuestaError('El huésped o la empresa no existen en este hotel'))
  @ApiConflictResponse(
    respuestaError('No autorizó guardarla, está archivada u otra persona cambió la ficha'),
  )
  async poner(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('huespedId') huespedId: string,
    @Body(new CuerpoValidado(esquemaAsociar)) cuerpo: CuerpoAsociar,
  ): Promise<RespuestaHuesped> {
    const id = idDeRuta(huespedId, huespedInexistente);
    const quien = solicitante(sesion, acceso);
    const vista = valorDe(await this.asociar.ejecutar(quien, id, cuerpo));
    return aHuesped(await this.fichas.completar(quien, vista));
  }
}
