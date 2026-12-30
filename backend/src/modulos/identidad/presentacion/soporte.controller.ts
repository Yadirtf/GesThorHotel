import { Body, Controller, Header, HttpCode, HttpStatus, Inject, Post, Res } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { cuerpoOpenApi } from '../../../compartido/presentacion/contrato/cuerpo-openapi';
import { ApiErroresComunes } from '../../../compartido/presentacion/contrato/errores-comunes.decorador';
import { esquemaErrorApi } from '../../../compartido/presentacion/contrato/esquema-error-api';
import {
  SesionActual,
  type SesionDePeticion,
} from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import {
  HORA,
  LimitePorCuenta,
} from '../../../compartido/presentacion/seguridad/limite-por-cuenta';
import { SoloOperador } from '../../../compartido/presentacion/seguridad/operador.decorador';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { DarSoporte } from '../aplicacion/dar-soporte';
import { ctxDe, exigir } from './errores-gestion-http';
import {
  credencialesDe,
  type CuerpoEntrarSoporte,
  type CuerpoSalirSoporte,
  esquemaEntrarSoporte,
  esquemaSalirSoporte,
  esquemaVisitaSoporte,
  type RespuestaVisitaSoporte,
} from './esquemas-gestion';

const error = (description: string) => ({ description, standardSchema: esquemaErrorApi });

/**
 * Entrar a mirar un hotel, 30 minutos y sin poder cambiar nada, y salir (#118, ADR-0044). Las dos van con la sesión del
 * operador, no con el token de soporte: así ninguna ruta abierta a soporte escribe.
 */
@ApiTags('consola')
@ApiErroresComunes()
@SoloOperador()
@Controller({ path: 'consola/soporte', version: '1' })
export class SoporteController {
  constructor(@Inject(DarSoporte) private readonly soporte: DarSoporte) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'soporte-entrar', topes: [[10, HORA]] })
  @ApiBody({ schema: cuerpoOpenApi(esquemaEntrarSoporte) })
  @ApiOkResponse({
    description: 'El token para mirar ese hotel. No se renueva',
    standardSchema: esquemaVisitaSoporte,
  })
  @ApiBadRequestResponse(error('Falta el motivo u otro dato: dice cuál'))
  @ApiForbiddenResponse(error('No es operador, o la contraseña o el código no coinciden'))
  @ApiNotFoundResponse(error('Ese hotel no existe'))
  @ApiServiceUnavailableResponse(error('Falta configurar la verificación en dos pasos'))
  async entrar(
    @SesionActual() sesion: SesionDePeticion,
    @Body(new CuerpoValidado(esquemaEntrarSoporte)) cuerpo: CuerpoEntrarSoporte,
    @Res({ passthrough: true }) respuesta: Response,
  ): Promise<RespuestaVisitaSoporte> {
    const r = await this.soporte.entrar(ctxDe(sesion), cuerpo, credencialesDe(cuerpo));
    const { accesoId, acceso, hotel } = exigir(r, respuesta);
    return { accesoId, tokenAcceso: acceso.token, venceEn: acceso.venceEn.toISOString(), hotel };
  }

  @Post('cierre')
  @HttpCode(HttpStatus.NO_CONTENT)
  @LimitePorCuenta({ nombre: 'soporte-salir', topes: [[60, HORA]] })
  @ApiBody({ schema: cuerpoOpenApi(esquemaSalirSoporte) })
  @ApiNoContentResponse({ description: 'Cerrado, o ya no estaba abierto' })
  @ApiBadRequestResponse(error('Acceso inválido'))
  async salir(
    @SesionActual() sesion: SesionDePeticion,
    @Body(new CuerpoValidado(esquemaSalirSoporte)) { accesoId }: CuerpoSalirSoporte,
    @Res({ passthrough: true }) respuesta: Response,
  ): Promise<void> {
    exigir(await this.soporte.salir(ctxDe(sesion), accesoId), respuesta);
  }
}
