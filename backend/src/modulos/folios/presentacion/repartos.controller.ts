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
import { RepartirCuenta } from '../aplicacion/repartir-cuenta';
import { errorFolio } from '../dominio/errores-folio';
import { valorDe } from './errores-folios-http';
import { aRespuestaFolio, esquemaFolio, type RespuestaFolio } from './esquemas-folios';
import { type CuerpoReparto, esquemaReparto } from './esquemas-repartos';

const noEncontrada = (): never =>
  valorDe({ ok: false, error: errorFolio('folio.reserva_no_encontrada') });

/** Dividir la cuenta de una reserva (#96). Sin PIN: cambia lo que se le cobra a cada quien (ADR-0012). */
@ApiTags('folios')
@ApiErroresComunes()
@Controller({ path: 'reservas/:reservaId/folio/repartos', version: '1' })
export class RepartosController {
  constructor(@Inject(RepartirCuenta) private readonly repartir: RepartirCuenta) {}

  @Post()
  @Requiere('folios.gestionar')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({
    nombre: 'folios-repartir',
    topes: [
      [20, MINUTO],
      [200, HORA],
    ],
  })
  @ApiBody({ schema: cuerpoOpenApi(esquemaReparto) })
  @ApiOkResponse({
    description: 'Como quedó la cuenta. Todos los cargos o ninguno. Repetirlo no cambia nada',
    standardSchema: esquemaFolio,
  })
  @ApiBadRequestResponse({
    description: 'Los porcentajes no suman 100',
    standardSchema: esquemaErrorApi,
  })
  @ApiNotFoundResponse({
    description: 'No hay esa reserva en la sede, o su cuenta no tiene ese cargo',
    standardSchema: esquemaErrorApi,
  })
  @ApiConflictResponse({
    description: 'Otra persona repartió antes, o una cuenta ya pagó más de lo que le quedaría',
    standardSchema: esquemaErrorApi,
  })
  async dividir(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('reservaId') reservaId: string,
    @Body(new CuerpoValidado(esquemaReparto)) cuerpo: CuerpoReparto,
  ): Promise<RespuestaFolio> {
    const folio = await this.repartir.ejecutar(
      solicitante(sesion, acceso),
      idDeRuta(reservaId, noEncontrada),
      cuerpo,
    );
    return aRespuestaFolio(valorDe(folio));
  }
}
