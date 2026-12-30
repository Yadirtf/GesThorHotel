import { Controller, Get, Header, Inject, Param, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import type { AccesoDePeticion } from '../../../compartido/dominio/acceso';
import { ApiErroresComunes } from '../../../compartido/presentacion/contrato/errores-comunes.decorador';
import { esquemaErrorApi } from '../../../compartido/presentacion/contrato/esquema-error-api';
import { valorDeInforme } from '../../../compartido/presentacion/filtros/valor-de-informe';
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
  LimitePorCuenta,
  MINUTO,
} from '../../../compartido/presentacion/seguridad/limite-por-cuenta';
import { idDeRuta, solicitante } from '../../../compartido/presentacion/seguridad/solicitud';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import {
  type ConsultaPeriodo,
  esquemaPeriodo,
} from '../../../compartido/presentacion/validacion/esquema-periodo';
import { ConsultarInformeCaja } from '../aplicacion/consultar-informe-caja';
import { cajaNoEncontrada, valorDeCaja } from './errores-caja-http';
import {
  aRespuestaCajas,
  aRespuestaDetalle,
  aRespuestaInformeCaja,
  type ConsultaCajas,
  esquemaCajasDelInforme,
  esquemaConsultaCajas,
  esquemaDetalleCaja,
  esquemaInformeCaja,
  type RespuestaCajasDelInforme,
  type RespuestaDetalleCaja,
  type RespuestaInformeCaja,
} from './esquemas-informe-caja';

const DIA = 'AAAA-MM-DD. Una caja es del día en que se abrió, que termina a las 5:00 a. m.';
const HASTA = 'AAAA-MM-DD, incluido. 31 días como máximo';

/** Lo que se recibió en la sede activa, de cajas ya cerradas (#110). Siempre con contraseña. */
@ApiTags('informes')
@ApiErroresComunes()
@Requiere('informes.ver')
@Controller({ path: 'informes/caja', version: '1' })
export class InformeCajaController {
  constructor(@Inject(ConsultarInformeCaja) private readonly consultar: ConsultarInformeCaja) {}

  @PermitidoASoporte()
  @Get()
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'informe-caja', topes: [[30, MINUTO]] })
  @ApiQuery({ name: 'desde', type: String, description: DIA })
  @ApiQuery({ name: 'hasta', type: String, description: HASTA })
  @ApiOkResponse({
    description: 'Por persona y medio de pago, y lo que retuvieron las empresas',
    standardSchema: esquemaInformeCaja,
  })
  @ApiBadRequestResponse({ description: 'Fechas inválidas', standardSchema: esquemaErrorApi })
  async resumen(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Query(new CuerpoValidado(esquemaPeriodo)) fechas: ConsultaPeriodo,
  ): Promise<RespuestaInformeCaja> {
    const leido = await this.consultar.resumen(solicitante(sesion, acceso), fechas);
    return aRespuestaInformeCaja(valorDeInforme(leido));
  }

  @PermitidoASoporte()
  @Get('turnos')
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'informe-caja-turnos', topes: [[30, MINUTO]] })
  @ApiQuery({ name: 'desde', type: String, description: DIA })
  @ApiQuery({ name: 'hasta', type: String, description: HASTA })
  @ApiQuery({ name: 'cursor', type: String, required: false, description: 'El `siguiente` previo' })
  @ApiOkResponse({
    description: 'Cada caja cerrada, con lo que conviene mirar',
    standardSchema: esquemaCajasDelInforme,
  })
  @ApiBadRequestResponse({ description: 'Filtros inválidos', standardSchema: esquemaErrorApi })
  async turnos(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Query(new CuerpoValidado(esquemaConsultaCajas)) { cursor, ...fechas }: ConsultaCajas,
  ): Promise<RespuestaCajasDelInforme> {
    const quien = solicitante(sesion, acceso);
    return aRespuestaCajas(
      valorDeInforme(await this.consultar.turnos(quien, fechas, cursor ?? null)),
    );
  }

  @PermitidoASoporte()
  @Get('turnos/:turnoId')
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'informe-caja-turno', topes: [[30, MINUTO]] })
  @ApiOkResponse({
    description: 'Esa caja, con sus devoluciones y anulaciones',
    standardSchema: esquemaDetalleCaja,
  })
  @ApiNotFoundResponse({
    description: 'No está en la sede, o sigue abierta',
    standardSchema: esquemaErrorApi,
  })
  async uno(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('turnoId') turnoId: string,
  ): Promise<RespuestaDetalleCaja> {
    const id = idDeRuta(turnoId, cajaNoEncontrada);
    return aRespuestaDetalle(
      valorDeCaja(await this.consultar.turno(solicitante(sesion, acceso), id)),
    );
  }
}
