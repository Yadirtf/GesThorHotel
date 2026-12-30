import { Body, Controller, Get, Header, HttpCode, HttpStatus, Inject, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Solicitante } from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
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
import { solicitante } from '../../../compartido/presentacion/seguridad/solicitud';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { CerrarDia } from '../aplicacion/cerrar-dia';
import { ConsultarCierre } from '../aplicacion/consultar-cierre';
import { valorDe } from './errores-cierre-http';
import {
  aRespuestaCierre,
  type CuerpoCerrarDia,
  esquemaCerrarDia,
  esquemaCierre,
  type RespuestaCierre,
} from './esquemas-cierre';

/** Cerrar el día de la sede activa (#109). Con contraseña: marca reservas, y queda a nombre de quien la escribió. */
@ApiTags('cierre-dia')
@ApiErroresComunes()
@Requiere('reservas.gestionar')
@Controller({ path: 'cierre-dia', version: '1' })
export class CierreDiaController {
  constructor(
    @Inject(ConsultarCierre) private readonly consultar: ConsultarCierre,
    @Inject(CerrarDia) private readonly cerrarDia: CerrarDia,
  ) {}

  @PermitidoASoporte()
  @Get()
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'cierre-ver', topes: [[60, MINUTO]] })
  @ApiOkResponse({
    description: 'Los días por cerrar y lo que quedó sin resolver. Nada de eso impide cerrar',
    standardSchema: esquemaCierre,
  })
  ver(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
  ): Promise<RespuestaCierre> {
    return this.vista(solicitante(sesion, acceso));
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({
    nombre: 'cierre-cerrar',
    topes: [
      [10, MINUTO],
      [60, HORA],
    ],
  })
  @ApiBody({ schema: cuerpoOpenApi(esquemaCerrarDia) })
  @ApiOkResponse({
    description: 'Como quedó. El mismo pedido repetido no cambia nada. No se deshace',
    standardSchema: esquemaCierre,
  })
  @ApiBadRequestResponse({ description: 'Datos inválidos', standardSchema: esquemaErrorApi })
  @ApiConflictResponse({
    description: 'El día no ha terminado, ya se cerró sin alguna de esas marcas, o algo cambió',
    standardSchema: esquemaErrorApi,
  })
  async cerrar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Body(new CuerpoValidado(esquemaCerrarDia)) cuerpo: CuerpoCerrarDia,
  ): Promise<RespuestaCierre> {
    const quien = solicitante(sesion, acceso);
    valorDe(await this.cerrarDia.ejecutar(quien, cuerpo));
    return this.vista(quien);
  }

  private async vista(quien: Solicitante): Promise<RespuestaCierre> {
    return aRespuestaCierre(await this.consultar.ejecutar(quien));
  }
}
