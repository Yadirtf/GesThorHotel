import { Controller, Get, Header, HttpStatus, Inject, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { AccesoDePeticion } from '../../../compartido/dominio/acceso';
import { ApiErroresComunes } from '../../../compartido/presentacion/contrato/errores-comunes.decorador';
import { esquemaErrorApi } from '../../../compartido/presentacion/contrato/esquema-error-api';
import { ExcepcionPublica } from '../../../compartido/presentacion/filtros/excepcion-publica';
import {
  AccesoActual,
  Requiere,
} from '../../../compartido/presentacion/seguridad/autorizacion.decorador';
import {
  type SesionDePeticion,
  SesionActual,
} from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import {
  LimitePorCuenta,
  MINUTO,
} from '../../../compartido/presentacion/seguridad/limite-por-cuenta';
import { solicitante } from '../../../compartido/presentacion/seguridad/solicitud';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { ConsultarOcupacion } from '../aplicacion/consultar-ocupacion';
import {
  aRespuestaOcupacion,
  type ConsultaPeriodo,
  esquemaOcupacion,
  esquemaPeriodo,
  type RespuestaOcupacion,
} from './esquemas-ocupacion';

/** Cuánto se vendió en la sede activa (#110). Siempre con contraseña: son las cifras del negocio. */
@ApiTags('informes')
@ApiErroresComunes()
@Requiere('informes.ver')
@Controller({ path: 'informes', version: '1' })
export class InformeOcupacionController {
  constructor(@Inject(ConsultarOcupacion) private readonly consultar: ConsultarOcupacion) {}

  @Get('ocupacion')
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'informe-ocupacion', topes: [[30, MINUTO]] })
  @ApiQuery({ name: 'desde', type: String, description: 'AAAA-MM-DD' })
  @ApiQuery({
    name: 'hasta',
    type: String,
    description: 'AAAA-MM-DD, incluido. Un año como máximo',
  })
  @ApiOkResponse({
    description: 'Ocupación, tarifa promedio e ingreso por habitación, por día y del periodo',
    standardSchema: esquemaOcupacion,
  })
  @ApiBadRequestResponse({ description: 'Fechas inválidas', standardSchema: esquemaErrorApi })
  async ocupacion(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Query(new CuerpoValidado(esquemaPeriodo)) fechas: ConsultaPeriodo,
  ): Promise<RespuestaOcupacion> {
    const leido = await this.consultar.ejecutar(solicitante(sesion, acceso), fechas);
    if (leido.ok) return aRespuestaOcupacion(leido.valor);
    const { codigo, mensaje } = leido.error;
    throw new ExcepcionPublica(HttpStatus.BAD_REQUEST, mensaje, { codigo });
  }
}
