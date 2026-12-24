import {
  Body,
  Controller,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
} from '@nestjs/common';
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
import { esquemaErrorApi } from '../../../compartido/presentacion/contrato/esquema-error-api';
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
import { RegistrarDevolucion } from '../aplicacion/registrar-devolucion';
import { errorFolio } from '../dominio/errores-folio';
import { valorDe } from './errores-folios-http';
import {
  aRespuestaFolio,
  type CuerpoDevolucion,
  esquemaDevolucion,
  esquemaFolio,
  type RespuestaFolio,
} from './esquemas-folios';

const noEncontrada = (): never =>
  valorDe({ ok: false, error: errorFolio('folio.reserva_no_encontrada') });

/** Dinero devuelto al huésped (#236). Sin PIN: sale de la caja a nombre de quien escribió su contraseña (ADR-0012). */
@ApiTags('folios')
@ApiErroresComunes()
@Controller({ path: 'reservas/:reservaId/folio/devoluciones', version: '1' })
export class DevolucionesController {
  constructor(@Inject(RegistrarDevolucion) private readonly devolver: RegistrarDevolucion) {}

  @Post()
  @Requiere('folios.gestionar')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({
    nombre: 'folios-devolucion',
    topes: [
      [20, MINUTO],
      [200, HORA],
    ],
  })
  @ApiBody({ schema: cuerpoOpenApi(esquemaDevolucion) })
  @ApiOkResponse({
    description:
      'Como quedó la cuenta. Desde el día de entrada, o si otra cuenta debe, también pide `folios.anular_pagos`. El mismo pedido repetido no se anota otra vez',
    standardSchema: esquemaFolio,
  })
  @ApiBadRequestResponse({ description: 'Datos inválidos', standardSchema: esquemaErrorApi })
  @ApiNotFoundResponse({
    description: 'No hay esa reserva en la sede',
    standardSchema: esquemaErrorApi,
  })
  @ApiConflictResponse({
    description:
      'No tiene su caja abierta, cambió lo que esa cuenta tiene a favor, es más que eso o el id ya se usó',
    standardSchema: esquemaErrorApi,
  })
  async registrar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('reservaId') reservaId: string,
    @Body(new CuerpoValidado(esquemaDevolucion)) cuerpo: CuerpoDevolucion,
  ): Promise<RespuestaFolio> {
    const folio = await this.devolver.ejecutar(
      solicitante(sesion, acceso),
      { ...cuerpo, reservaId: idDeRuta(reservaId, noEncontrada) },
      acceso.permisos.includes('folios.anular_pagos'),
    );
    return aRespuestaFolio(valorDe(folio));
  }
}
