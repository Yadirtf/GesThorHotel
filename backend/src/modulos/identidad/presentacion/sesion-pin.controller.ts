import {
  Body,
  Controller,
  Get,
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
  ApiForbiddenResponse,
  ApiOkResponse,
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
import { EntrarConPin } from '../aplicacion/entrar-con-pin';
import { leerCookieDispositivo } from './cookie-dispositivo';
import { leerCookieSesion } from './cookie-sesion';
import { entregarSesion } from './entregar-sesion';
import { exigirPin } from './errores-pin-http';
import { esquemaSesionAbierta, type RespuestaSesionAbierta } from './esquemas-sesion';
import {
  type CuerpoEntrarConPin,
  esquemaEntrarConPin,
  esquemaPersonasDelDispositivo,
  type RespuestaPersonasDelDispositivo,
} from './esquemas-pin';
import { OrigenConfiableGuard } from './origen-confiable.guard';

const error = (description: string) => ({ description, standardSchema: esquemaErrorApi });

/** Cambiar de persona con PIN en un dispositivo compartido (#66). Públicas: las protege la cookie del dispositivo. */
@ApiTags('sesion')
@ApiErroresComunes()
@Publica()
@Controller({ path: 'sesion/pin', version: '1' })
export class SesionPinController {
  constructor(@Inject(EntrarConPin) private readonly entrar: EntrarConPin) {}

  /** Solo lee: sin guarda de origen, porque CORS no deja leer la respuesta desde otro sitio y la cookie es SameSite. */
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Get('personas')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({
    description: 'Quiénes entran con PIN en este dispositivo',
    standardSchema: esquemaPersonasDelDispositivo,
  })
  async personas(@Req() peticion: Request): Promise<RespuestaPersonasDelDispositivo> {
    const compartido = await this.entrar.personas(leerCookieDispositivo(peticion));
    return {
      compartido: compartido && { ...compartido, personas: [...compartido.personas] },
    };
  }

  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @UseGuards(OrigenConfiableGuard)
  @Post()
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiBody({ schema: cuerpoOpenApi(esquemaEntrarConPin) })
  @ApiOkResponse({ description: 'Sesión abierta', standardSchema: esquemaSesionAbierta })
  @ApiUnauthorizedResponse(error('El PIN no coincide'))
  @ApiForbiddenResponse(error('Varios intentos: debe entrar con su contraseña'))
  @ApiConflictResponse(error('El navegador no es un dispositivo compartido'))
  @ApiTooManyRequestsResponse(error('Demasiados intentos en este dispositivo'))
  async conPin(
    @Body(new CuerpoValidado(esquemaEntrarConPin)) cuerpo: CuerpoEntrarConPin,
    @Req() peticion: Request,
    @Res({ passthrough: true }) respuesta: Response,
  ): Promise<RespuestaSesionAbierta> {
    const resultado = await this.entrar.ejecutar({
      ...cuerpo,
      dispositivo: leerCookieDispositivo(peticion),
      refreshAnterior: leerCookieSesion(peticion),
      ipAproximada: prefijoIp(peticion.ip ?? '', 'guardar'),
      agente: peticion.headers['user-agent'] ?? '',
    });
    return entregarSesion(exigirPin(resultado, respuesta), respuesta);
  }
}
