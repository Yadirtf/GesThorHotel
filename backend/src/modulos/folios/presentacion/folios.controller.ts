import {
  Body,
  Controller,
  Get,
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
import { idDeRuta, solicitante } from '../../../compartido/presentacion/seguridad/solicitud';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { CargarConsumo } from '../aplicacion/cargar-consumo';
import { ConsultarFolio } from '../aplicacion/consultar-folio';
import { RegistrarPago } from '../aplicacion/registrar-pago';
import { errorFolio } from '../dominio/errores-folio';
import { valorDe } from './errores-folios-http';
import {
  aRespuestaFolio,
  type CuerpoConsumo,
  type CuerpoPago,
  esquemaConsumo,
  esquemaFolio,
  esquemaPago,
  type RespuestaFolio,
} from './esquemas-folios';

const noEncontrada = (): never =>
  valorDe({ ok: false, error: errorFolio('folio.reserva_no_encontrada') });

/** La cuenta de una reserva: lo que consume, lo que paga y lo que falta (#86). */
@ApiTags('folios')
@ApiErroresComunes()
@Requiere('folios.gestionar')
@ApiNotFoundResponse({
  description: 'No hay esa reserva en la sede',
  standardSchema: esquemaErrorApi,
})
@Controller({ path: 'reservas/:reservaId/folio', version: '1' })
export class FoliosController {
  constructor(
    @Inject(ConsultarFolio) private readonly consultar: ConsultarFolio,
    @Inject(CargarConsumo) private readonly cargar: CargarConsumo,
    @Inject(RegistrarPago) private readonly pagar: RegistrarPago,
  ) {}

  @PermitidoASoporte()
  @Get()
  @PermitidoConPin()
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'folios-ver', topes: [[120, MINUTO]] })
  @ApiOkResponse({
    description:
      'Cuánto falta por pagar y por qué. Con PIN, solo si sigue en pie y no ha terminado',
    standardSchema: esquemaFolio,
  })
  async ver(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('reservaId') reservaId: string,
  ): Promise<RespuestaFolio> {
    const folio = await this.consultar.ejecutar(
      solicitante(sesion, acceso),
      idDeRuta(reservaId, noEncontrada),
      sesion.metodo === 'pin',
    );
    return aRespuestaFolio(valorDe(folio));
  }

  @Post('consumos')
  @PermitidoConPin()
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({
    nombre: 'folios-consumo',
    topes: [
      [30, MINUTO],
      [300, HORA],
    ],
  })
  @ApiBody({ schema: cuerpoOpenApi(esquemaConsumo) })
  @ApiOkResponse({
    description: 'Como quedó la cuenta. El mismo pedido repetido no se cobra otra vez',
    standardSchema: esquemaFolio,
  })
  @ApiBadRequestResponse({ description: 'Datos inválidos', standardSchema: esquemaErrorApi })
  @ApiConflictResponse({
    description: 'Hoy no se le agregan consumos, o el id ya se usó',
    standardSchema: esquemaErrorApi,
  })
  async consumo(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('reservaId') reservaId: string,
    @Body(new CuerpoValidado(esquemaConsumo)) cuerpo: CuerpoConsumo,
  ): Promise<RespuestaFolio> {
    const folio = await this.cargar.ejecutar(
      solicitante(sesion, acceso),
      { ...cuerpo, reservaId: idDeRuta(reservaId, noEncontrada) },
      sesion.metodo === 'pin',
    );
    return aRespuestaFolio(valorDe(folio));
  }

  // Sin PIN: recibir dinero queda a nombre de alguien que escribió su contraseña (ADR-0012).
  @Post('pagos')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({
    nombre: 'folios-pago',
    topes: [
      [20, MINUTO],
      [200, HORA],
    ],
  })
  @ApiBody({ schema: cuerpoOpenApi(esquemaPago) })
  @ApiOkResponse({
    description: 'Como quedó la cuenta. El mismo pedido repetido no se anota otra vez',
    standardSchema: esquemaFolio,
  })
  @ApiBadRequestResponse({ description: 'Datos inválidos', standardSchema: esquemaErrorApi })
  @ApiConflictResponse({
    description:
      'No tiene su caja abierta, cambió lo que falta, el pago es mayor que eso o el id ya se usó',
    standardSchema: esquemaErrorApi,
  })
  async pago(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('reservaId') reservaId: string,
    @Body(new CuerpoValidado(esquemaPago)) cuerpo: CuerpoPago,
  ): Promise<RespuestaFolio> {
    const folio = await this.pagar.ejecutar(solicitante(sesion, acceso), {
      ...cuerpo,
      reservaId: idDeRuta(reservaId, noEncontrada),
    });
    return aRespuestaFolio(valorDe(folio));
  }
}
