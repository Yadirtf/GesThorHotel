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
import { ConsultarTraslados } from '../aplicacion/consultar-traslados';
import { DeshacerTraslado } from '../aplicacion/deshacer-traslado';
import { TrasladarSaldo } from '../aplicacion/trasladar-saldo';
import { errorFolio } from '../dominio/errores-folio';
import { valorDe } from './errores-folios-http';
import {
  aRespuestaTraslados,
  type CuerpoDeshacerTraslado,
  type CuerpoTraslado,
  esquemaDeshacerTraslado,
  esquemaTraslado,
  esquemaTraslados,
  type RespuestaTraslados,
} from './esquemas-cartera';
import { aRespuestaFolio, esquemaFolio, type RespuestaFolio } from './esquemas-folios';

const TOPE = {
  nombre: 'folios-traslado',
  topes: [
    [20, MINUTO],
    [200, HORA],
  ],
} as const;
const noHay = (codigo: 'folio.reserva_no_encontrada' | 'folio.traslado_no_encontrado') => () =>
  valorDe<never>({ ok: false, error: errorFolio(codigo) });

/**
 * Lo que de una reserva paga una empresa (#101, ADR-0033). Nada se abre con PIN: con él no se ve la empresa ni se cambia
 * quién debe (ADR-0012).
 */
@ApiTags('folios')
@ApiErroresComunes()
@ApiNotFoundResponse({
  description: 'No hay esa reserva en la sede, esa empresa o ese traslado',
  standardSchema: esquemaErrorApi,
})
@Controller({ path: 'reservas/:reservaId/folio/traslados', version: '1' })
export class TrasladosController {
  constructor(
    @Inject(ConsultarTraslados) private readonly consultar: ConsultarTraslados,
    @Inject(TrasladarSaldo) private readonly trasladar: TrasladarSaldo,
    @Inject(DeshacerTraslado) private readonly deshacer: DeshacerTraslado,
  ) {}

  @PermitidoASoporte()
  @Get()
  @Requiere('folios.gestionar')
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'folios-traslados-ver', topes: [[120, MINUTO]] })
  @ApiOkResponse({
    description: 'La empresa a la que se le factura y lo que ya se le pasó',
    standardSchema: esquemaTraslados,
  })
  async ver(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('reservaId') reservaId: string,
  ): Promise<RespuestaTraslados> {
    const vista = await this.consultar.ejecutar(
      solicitante(sesion, acceso),
      idDeRuta(reservaId, noHay('folio.reserva_no_encontrada')),
    );
    return aRespuestaTraslados(valorDe(vista));
  }

  @Post()
  @Requiere('folios.gestionar')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta(TOPE)
  @ApiBody({ schema: cuerpoOpenApi(esquemaTraslado) })
  @ApiOkResponse({
    description: 'Como quedó la cuenta. El mismo pedido repetido no la pasa otra vez',
    standardSchema: esquemaFolio,
  })
  @ApiBadRequestResponse({ description: 'Datos inválidos', standardSchema: esquemaErrorApi })
  @ApiConflictResponse({
    description:
      'Falta el check-in, cambió lo que falta, la paga otra empresa, o esa no tiene crédito o llegó a su tope',
    standardSchema: esquemaErrorApi,
  })
  async pasar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('reservaId') reservaId: string,
    @Body(new CuerpoValidado(esquemaTraslado)) cuerpo: CuerpoTraslado,
  ): Promise<RespuestaFolio> {
    const folio = await this.trasladar.ejecutar(
      solicitante(sesion, acceso),
      { ...cuerpo, reservaId: idDeRuta(reservaId, noHay('folio.reserva_no_encontrada')) },
      acceso.permisos.includes('folios.anular_pagos'),
    );
    return aRespuestaFolio(valorDe(folio));
  }

  @Post(':trasladoId/anulacion')
  @Requiere('folios.anular_pagos')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta(TOPE)
  @ApiBody({ schema: cuerpoOpenApi(esquemaDeshacerTraslado) })
  @ApiOkResponse({
    description: 'Como quedó la cuenta: vuelve a faltar. Repetirlo no lo deshace otra vez',
    standardSchema: esquemaFolio,
  })
  @ApiBadRequestResponse({ description: 'Falta el motivo', standardSchema: esquemaErrorApi })
  @ApiConflictResponse({ description: 'Ya estaba deshecho', standardSchema: esquemaErrorApi })
  async anular(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('reservaId') reservaId: string,
    @Param('trasladoId') trasladoId: string,
    @Body(new CuerpoValidado(esquemaDeshacerTraslado)) { motivo }: CuerpoDeshacerTraslado,
  ): Promise<RespuestaFolio> {
    const folio = await this.deshacer.ejecutar(
      solicitante(sesion, acceso),
      idDeRuta(reservaId, noHay('folio.reserva_no_encontrada')),
      { trasladoId: idDeRuta(trasladoId, noHay('folio.traslado_no_encontrado')), motivo },
    );
    return aRespuestaFolio(valorDe(folio));
  }
}
