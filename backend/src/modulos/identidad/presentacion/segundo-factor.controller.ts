import {
  Body,
  Controller,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBody,
  ApiConflictResponse,
  ApiOkResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { cuerpoOpenApi } from '../../../compartido/presentacion/contrato/cuerpo-openapi';
import { ApiErroresComunes } from '../../../compartido/presentacion/contrato/errores-comunes.decorador';
import { esquemaErrorApi } from '../../../compartido/presentacion/contrato/esquema-error-api';
import { prefijoIp } from '../../../compartido/presentacion/red/prefijo-ip';
import { Publica } from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { ActivarSegundoFactor } from '../aplicacion/activar-segundo-factor';
import { VerificarSegundoFactor } from '../aplicacion/verificar-segundo-factor';
import { leerCookieDispositivo } from './cookie-dispositivo';
import { entregarSesion, exigirExito } from './entregar-sesion';
import {
  type CuerpoActivacion,
  type CuerpoVerificacion,
  esquemaActivacion,
  esquemaSegundoFactorActivado,
  esquemaSesionVerificada,
  esquemaVerificacion,
  type RespuestaSegundoFactorActivado,
  type RespuestaSesionVerificada,
} from './esquemas-segundo-factor';
import { OrigenConfiableGuard } from './origen-confiable.guard';

const error = (descripcion: string) => ({
  description: descripcion,
  standardSchema: esquemaErrorApi,
});

/**
 * El segundo paso de entrar (#62). Públicas: las protege el desafío de un solo uso que dio la contraseña, sus
 * 5 intentos y el freno por cuenta; ponen la cookie, así que exigen origen confiable.
 */
@ApiTags('sesion')
@ApiErroresComunes()
@Controller({ path: 'sesion/segundo-factor', version: '1' })
export class SegundoFactorController {
  constructor(
    @Inject(VerificarSegundoFactor) private readonly verificar: VerificarSegundoFactor,
    @Inject(ActivarSegundoFactor) private readonly activar: ActivarSegundoFactor,
  ) {}

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Publica()
  @UseGuards(OrigenConfiableGuard)
  @Post()
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiBody({ schema: cuerpoOpenApi(esquemaVerificacion) })
  @ApiOkResponse({ description: 'Sesión abierta', standardSchema: esquemaSesionVerificada })
  @ApiUnauthorizedResponse(error('Código equivocado, o desafío vencido o agotado'))
  @ApiTooManyRequestsResponse(error('Demasiados códigos equivocados: esperar'))
  @ApiServiceUnavailableResponse(error('Sin configurar'))
  async verificarCodigo(
    @Body(new CuerpoValidado(esquemaVerificacion)) cuerpo: CuerpoVerificacion,
    @Req() peticion: Request,
    @Res({ passthrough: true }) respuesta: Response,
  ): Promise<RespuestaSesionVerificada> {
    const resultado = await this.verificar.ejecutar({
      desafio: cuerpo.desafio,
      codigo:
        cuerpo.codigoRecuperacion !== undefined
          ? { tipo: 'recuperacion', codigo: cuerpo.codigoRecuperacion }
          : { tipo: 'app', codigo: cuerpo.codigo ?? '' },
      ip: prefijoIp(peticion.ip ?? '', 'guardar'),
      agente: peticion.headers['user-agent'] ?? '',
      dispositivo: leerCookieDispositivo(peticion),
    });
    const sesion = exigirExito(resultado, respuesta);
    return { ...entregarSesion(sesion, respuesta), codigosRestantes: sesion.codigosRestantes };
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Publica()
  @UseGuards(OrigenConfiableGuard)
  @Post('activar')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiBody({ schema: cuerpoOpenApi(esquemaActivacion) })
  @ApiOkResponse({
    description: 'App conectada y sesión abierta; códigos de recuperación',
    standardSchema: esquemaSegundoFactorActivado,
  })
  @ApiUnauthorizedResponse(error('Código equivocado, o desafío vencido o agotado'))
  @ApiConflictResponse(error('La cuenta ya tenía la verificación en dos pasos'))
  @ApiServiceUnavailableResponse(error('Sin configurar'))
  async activarApp(
    @Body(new CuerpoValidado(esquemaActivacion)) cuerpo: CuerpoActivacion,
    @Req() peticion: Request,
    @Res({ passthrough: true }) respuesta: Response,
  ): Promise<RespuestaSegundoFactorActivado> {
    const resultado = await this.activar.ejecutar({
      desafio: cuerpo.desafio,
      codigo: cuerpo.codigo,
      ip: prefijoIp(peticion.ip ?? '', 'guardar'),
      agente: peticion.headers['user-agent'] ?? '',
      dispositivo: leerCookieDispositivo(peticion),
    });
    const activado = exigirExito(resultado, respuesta);
    return {
      ...entregarSesion(activado, respuesta),
      codigosRecuperacion: [...activado.codigosRecuperacion],
    };
  }
}
