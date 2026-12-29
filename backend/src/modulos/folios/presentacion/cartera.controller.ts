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
import { idDeRuta, solicitante } from '../../../compartido/presentacion/seguridad/solicitud';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { ConsultarCartera } from '../aplicacion/consultar-cartera';
import { errorFolio } from '../dominio/errores-folio';
import { valorDe } from './errores-folios-http';
import { aRespuestaCartera, esquemaCartera, type RespuestaCartera } from './esquemas-cartera';
import {
  aRespuestaEstadoDeCuenta,
  type ConsultaCartera,
  esquemaConsultaCartera,
  esquemaEstadoDeCuenta,
  type RespuestaEstadoDeCuenta,
} from './esquemas-estado-de-cuenta';

const sinEmpresa = (): never =>
  valorDe({ ok: false, error: errorFolio('folio.empresa_no_encontrada') });

/** Lo que las empresas le deben al hotel (#101): para quien les cobra, sin decir quién se alojó. */
@ApiTags('cartera')
@ApiErroresComunes()
@Requiere('cartera.ver')
@Controller({ path: 'cartera', version: '1' })
export class CarteraController {
  constructor(@Inject(ConsultarCartera) private readonly consultar: ConsultarCartera) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'cartera', topes: [[60, MINUTO]] })
  @ApiOkResponse({
    description: 'Las que deben y las que ya pagaron, hasta 100',
    standardSchema: esquemaCartera,
  })
  async empresas(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
  ): Promise<RespuestaCartera> {
    return aRespuestaCartera(await this.consultar.empresas(solicitante(sesion, acceso)));
  }

  @Get(':companiaId')
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'cartera-estado', topes: [[60, MINUTO]] })
  @ApiQuery({ name: 'cursor', type: String, required: false, description: 'El `siguiente` previo' })
  @ApiOkResponse({ description: 'Su estado de cuenta', standardSchema: esquemaEstadoDeCuenta })
  @ApiBadRequestResponse({ description: 'Cursor inválido', standardSchema: esquemaErrorApi })
  @ApiNotFoundResponse({ description: 'No existe en este hotel', standardSchema: esquemaErrorApi })
  async estadoDeCuenta(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('companiaId') companiaId: string,
    @Query(new CuerpoValidado(esquemaConsultaCartera)) { cursor }: ConsultaCartera,
  ): Promise<RespuestaEstadoDeCuenta> {
    const estado = await this.consultar.estadoDeCuenta(
      solicitante(sesion, acceso),
      idDeRuta(companiaId, sinEmpresa),
      cursor ?? null,
    );
    return aRespuestaEstadoDeCuenta(estado ?? sinEmpresa());
  }
}
