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
import { AnularMovimiento } from '../aplicacion/anular-movimiento';
import type { PedidoDeAnulacion } from '../dominio/anulacion';
import { errorFolio } from '../dominio/errores-folio';
import { valorDe } from './errores-folios-http';
import {
  aRespuestaFolio,
  type CuerpoAnularConsumo,
  type CuerpoAnularPago,
  esquemaAnularConsumo,
  esquemaAnularPago,
  esquemaFolio,
  type RespuestaFolio,
} from './esquemas-folios';

const TOPE = {
  nombre: 'folios-anular',
  topes: [
    [20, MINUTO],
    [200, HORA],
  ],
} as const;
const noHay = (codigo: 'folio.reserva_no_encontrada' | 'folio.movimiento_no_encontrado') => () =>
  valorDe<never>({ ok: false, error: errorFolio(codigo) });

/**
 * Anular lo que se anotó mal (#87). Son dos rutas porque piden permisos distintos. Ninguna se abre con PIN: baja lo que
 * se debe o lo que se recibió, y queda a nombre de alguien que escribió su contraseña (ADR-0012).
 */
@ApiTags('folios')
@ApiErroresComunes()
@ApiNotFoundResponse({
  description: 'No hay esa reserva en la sede, o su cuenta no tiene ese renglón',
  standardSchema: esquemaErrorApi,
})
@ApiBadRequestResponse({ description: 'Falta el motivo', standardSchema: esquemaErrorApi })
@ApiConflictResponse({
  description: 'Ya estaba anulado, o es una anulación',
  standardSchema: esquemaErrorApi,
})
@Controller({ path: 'reservas/:reservaId/folio', version: '1' })
export class AnulacionesController {
  constructor(@Inject(AnularMovimiento) private readonly anular: AnularMovimiento) {}

  @Post('consumos/:movimientoId/anulacion')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @Requiere('folios.gestionar')
  @LimitePorCuenta(TOPE)
  @ApiBody({ schema: cuerpoOpenApi(esquemaAnularConsumo) })
  @ApiOkResponse({
    description: 'Como quedó la cuenta. El mismo pedido repetido no lo anula otra vez',
    standardSchema: esquemaFolio,
  })
  consumo(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('reservaId') reservaId: string,
    @Param('movimientoId') movimientoId: string,
    @Body(new CuerpoValidado(esquemaAnularConsumo)) { motivo }: CuerpoAnularConsumo,
  ): Promise<RespuestaFolio> {
    return this.anularlo(sesion, acceso, reservaId, { movimientoId, tipo: 'consumo', motivo });
  }

  @Post('pagos/:movimientoId/anulacion')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @Requiere('folios.anular_pagos')
  @LimitePorCuenta(TOPE)
  @ApiBody({ schema: cuerpoOpenApi(esquemaAnularPago) })
  @ApiOkResponse({
    description:
      'Como quedó la cuenta. También anula una devolución. No mueve dinero. Lo que recibió uno mismo en su caja pide `folios.anular_propios`',
    standardSchema: esquemaFolio,
  })
  pago(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('reservaId') reservaId: string,
    @Param('movimientoId') movimientoId: string,
    @Body(new CuerpoValidado(esquemaAnularPago)) { motivo }: CuerpoAnularPago,
  ): Promise<RespuestaFolio> {
    return this.anularlo(sesion, acceso, reservaId, { movimientoId, tipo: 'pago', motivo });
  }

  private async anularlo(
    sesion: SesionDePeticion,
    acceso: AccesoDePeticion,
    reservaId: string,
    pedido: PedidoDeAnulacion,
  ): Promise<RespuestaFolio> {
    const folio = await this.anular.ejecutar(
      solicitante(sesion, acceso),
      idDeRuta(reservaId, noHay('folio.reserva_no_encontrada')),
      {
        ...pedido,
        movimientoId: idDeRuta(pedido.movimientoId, noHay('folio.movimiento_no_encontrado')),
      },
      {
        autoriza: acceso.permisos.includes('folios.anular_pagos'),
        tambienPropios: acceso.permisos.includes('folios.anular_propios'),
      },
    );
    return aRespuestaFolio(valorDe(folio));
  }
}
