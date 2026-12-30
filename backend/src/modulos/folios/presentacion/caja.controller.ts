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
import { AbrirCaja } from '../aplicacion/abrir-caja';
import { CerrarCaja } from '../aplicacion/cerrar-caja';
import { ConsultarCaja } from '../aplicacion/consultar-caja';
import { cajaNoEncontrada, valorDeCaja } from './errores-caja-http';
import {
  aRespuestaCierre,
  aRespuestaMiCaja,
  type CuerpoAbrir,
  type CuerpoCierre,
  esquemaAbrir,
  esquemaCierre,
  esquemaMiCaja,
  esquemaResultadoCierre,
  type RespuestaCierre,
  type RespuestaMiCaja,
} from './esquemas-caja';

/** Abrir y cerrar la caja de cada turno (#97). Sin PIN: responde por el dinero quien escribió su contraseña (ADR-0012). */
@ApiTags('caja')
@ApiErroresComunes()
@Requiere('folios.gestionar')
@Controller({ path: 'caja', version: '1' })
export class CajaController {
  constructor(
    @Inject(ConsultarCaja) private readonly consultar: ConsultarCaja,
    @Inject(AbrirCaja) private readonly abrir: AbrirCaja,
    @Inject(CerrarCaja) private readonly cerrar: CerrarCaja,
  ) {}

  @PermitidoASoporte()
  @Get()
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'caja-mia', topes: [[60, MINUTO]] })
  @ApiOkResponse({ description: 'La caja de quien pregunta', standardSchema: esquemaMiCaja })
  async mia(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
  ): Promise<RespuestaMiCaja> {
    return aRespuestaMiCaja(await this.consultar.mia(solicitante(sesion, acceso)));
  }

  @Post('turnos')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({
    nombre: 'caja-abrir',
    topes: [
      [10, MINUTO],
      [60, HORA],
    ],
  })
  @ApiBody({ schema: cuerpoOpenApi(esquemaAbrir) })
  @ApiOkResponse({
    description: 'Como quedó. El mismo pedido repetido no abre otra',
    standardSchema: esquemaMiCaja,
  })
  @ApiBadRequestResponse({ description: 'Datos inválidos', standardSchema: esquemaErrorApi })
  @ApiConflictResponse({
    description: 'Ya tiene una abierta en la sede, o el id ya se usó',
    standardSchema: esquemaErrorApi,
  })
  async abrirla(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Body(new CuerpoValidado(esquemaAbrir)) cuerpo: CuerpoAbrir,
  ): Promise<RespuestaMiCaja> {
    const quien = solicitante(sesion, acceso);
    valorDeCaja(await this.abrir.ejecutar(quien, cuerpo));
    return aRespuestaMiCaja(await this.consultar.mia(quien));
  }

  @Post('turnos/:turnoId/cierre')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({
    nombre: 'caja-cerrar',
    topes: [
      [10, MINUTO],
      [60, HORA],
    ],
  })
  @ApiBody({ schema: cuerpoOpenApi(esquemaCierre) })
  @ApiOkResponse({
    description:
      'La cierra si cuadra, o si cada diferencia trae su motivo. Si no, dice las diferencias y sigue abierta. La de otra persona pide `caja.supervisar`',
    standardSchema: esquemaResultadoCierre,
  })
  @ApiBadRequestResponse({ description: 'Datos inválidos', standardSchema: esquemaErrorApi })
  @ApiNotFoundResponse({
    description: 'No está en la sede, o es de otra persona y no supervisa',
    standardSchema: esquemaErrorApi,
  })
  @ApiConflictResponse({
    description: 'Ya se cerró con otro conteo',
    standardSchema: esquemaErrorApi,
  })
  async cerrarla(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('turnoId') turnoId: string,
    @Body(new CuerpoValidado(esquemaCierre)) cuerpo: CuerpoCierre,
  ): Promise<RespuestaCierre> {
    const resultado = await this.cerrar.ejecutar(
      solicitante(sesion, acceso),
      { ...cuerpo, turnoId: idDeRuta(turnoId, cajaNoEncontrada) },
      acceso.permisos.includes('caja.supervisar'),
    );
    return aRespuestaCierre(valorDeCaja(resultado));
  }
}
