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
import { AnularPagoCompania } from '../aplicacion/anular-pago-compania';
import { RegistrarPagoCompania } from '../aplicacion/registrar-pago-compania';
import { errorFolio } from '../dominio/errores-folio';
import { valorDe } from './errores-folios-http';
import {
  type CuerpoAnularPagoCompania,
  type CuerpoPagoCompania,
  esquemaAnularPagoCompania,
  esquemaPagoCompania,
  esquemaSaldoEnSede,
  type RespuestaSaldoEnSede,
} from './esquemas-pagos-compania';

const TOPE = {
  nombre: 'cartera-pagos',
  topes: [
    [20, MINUTO],
    [200, HORA],
  ],
} as const;
const noHay = (codigo: 'folio.empresa_no_encontrada' | 'folio.pago_no_encontrado') => () =>
  valorDe<never>({ ok: false, error: errorFolio(codigo) });

/** Lo que pagan las empresas de lo que deben en la sede (#101, ADR-0034). Nada se abre con PIN (ADR-0012). */
@ApiTags('cartera')
@ApiErroresComunes()
@ApiBadRequestResponse({ description: 'Datos inválidos', standardSchema: esquemaErrorApi })
@ApiNotFoundResponse({
  description: 'No hay esa empresa en el hotel, o ese pago en la sede',
  standardSchema: esquemaErrorApi,
})
@Controller({ path: 'cartera/:companiaId/pagos', version: '1' })
export class PagosCompaniaController {
  constructor(
    @Inject(RegistrarPagoCompania) private readonly registrar: RegistrarPagoCompania,
    @Inject(AnularPagoCompania) private readonly anular: AnularPagoCompania,
  ) {}

  @Post()
  @Requiere('cartera.cobrar')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta(TOPE)
  @ApiBody({ schema: cuerpoOpenApi(esquemaPagoCompania) })
  @ApiOkResponse({
    description: 'Lo que sigue debiendo. El mismo pedido repetido no lo anota otra vez',
    standardSchema: esquemaSaldoEnSede,
  })
  @ApiConflictResponse({
    description:
      'Cambió lo que debe, es más de lo que debe, se retuvo demasiado, falta abrir la caja, o ese id ya se usó o se anuló',
    standardSchema: esquemaErrorApi,
  })
  async pagar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('companiaId') companiaId: string,
    @Body(new CuerpoValidado(esquemaPagoCompania)) cuerpo: CuerpoPagoCompania,
  ): Promise<RespuestaSaldoEnSede> {
    const { pagoId, monto, saldoVisto } = cuerpo;
    const empresa = idDeRuta(companiaId, noHay('folio.empresa_no_encontrada'));
    const debe = await this.registrar.ejecutar(solicitante(sesion, acceso), {
      ...{ pagoId, monto, saldoVisto, companiaId: empresa },
      ...(cuerpo.clase === 'pago'
        ? { medio: cuerpo.medio, retencion: null }
        : { medio: null, retencion: cuerpo.retencion }),
    });
    return { saldoEnSede: valorDe(debe).aTexto() };
  }

  @Post(':pagoId/anulacion')
  @Requiere('folios.anular_pagos')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta(TOPE)
  @ApiBody({ schema: cuerpoOpenApi(esquemaAnularPagoCompania) })
  @ApiOkResponse({
    description:
      'Lo que vuelve a deber. No mueve dinero. Lo que recibió uno mismo en su caja pide `folios.anular_propios`',
    standardSchema: esquemaSaldoEnSede,
  })
  @ApiConflictResponse({
    description: 'Ya estaba anulado, es una anulación, o la empresa está archivada',
    standardSchema: esquemaErrorApi,
  })
  async anularlo(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('companiaId') companiaId: string,
    @Param('pagoId') pagoId: string,
    @Body(new CuerpoValidado(esquemaAnularPagoCompania)) { motivo }: CuerpoAnularPagoCompania,
  ): Promise<RespuestaSaldoEnSede> {
    const debe = await this.anular.ejecutar(
      solicitante(sesion, acceso),
      {
        companiaId: idDeRuta(companiaId, noHay('folio.empresa_no_encontrada')),
        ...{ pagoId: idDeRuta(pagoId, noHay('folio.pago_no_encontrado')), motivo },
      },
      acceso.permisos.includes('folios.anular_propios'),
    );
    return { saldoEnSede: valorDe(debe).aTexto() };
  }
}
