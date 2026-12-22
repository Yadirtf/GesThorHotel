import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Put,
  Res,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { cuerpoOpenApi } from '../../../compartido/presentacion/contrato/cuerpo-openapi';
import { ApiErroresComunes } from '../../../compartido/presentacion/contrato/errores-comunes.decorador';
import { esquemaErrorApi } from '../../../compartido/presentacion/contrato/esquema-error-api';
import { SoloSesion } from '../../../compartido/presentacion/seguridad/autorizacion.decorador';
import {
  SesionActual,
  type SesionDePeticion,
} from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { GestionarMiPin } from '../aplicacion/gestionar-mi-pin';
import { ctxConContrasena } from './errores-gestion-http';
import { exigirPin } from './errores-pin-http';
import {
  type CuerpoDefinirPin,
  esquemaDefinirPin,
  esquemaMiPin,
  type RespuestaMiPin,
} from './esquemas-pin';

const error = (description: string) => ({ description, standardSchema: esquemaErrorApi });

/** El PIN propio (#66). Una sesión de PIN no lo ve ni lo cambia. */
@ApiTags('cuenta')
@ApiErroresComunes()
@SoloSesion()
@Controller({ path: 'cuenta/pin', version: '1' })
export class MiPinController {
  constructor(@Inject(GestionarMiPin) private readonly gestionar: GestionarMiPin) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ description: 'Si tengo PIN y si puedo tenerlo', standardSchema: esquemaMiPin })
  estado(@SesionActual() sesion: SesionDePeticion): Promise<RespuestaMiPin> {
    return this.gestionar.estado(ctxConContrasena(sesion));
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Put()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBody({ schema: cuerpoOpenApi(esquemaDefinirPin) })
  @ApiNoContentResponse({
    description: 'PIN guardado; las sesiones abiertas con el anterior, cerradas',
  })
  @ApiBadRequestResponse(error('El PIN no sirve'))
  @ApiForbiddenResponse(error('La contraseña no coincide'))
  @ApiConflictResponse(error('Su cuenta entra con código y no usa PIN'))
  @ApiTooManyRequestsResponse(error('Demasiados intentos: esperar'))
  async definir(
    @SesionActual() sesion: SesionDePeticion,
    @Body(new CuerpoValidado(esquemaDefinirPin)) cuerpo: CuerpoDefinirPin,
    @Res({ passthrough: true }) respuesta: Response,
  ): Promise<void> {
    exigirPin(
      await this.gestionar.definir(ctxConContrasena(sesion), cuerpo.pin, cuerpo.contrasena),
      respuesta,
    );
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Ya no tiene PIN' })
  async quitar(@SesionActual() sesion: SesionDePeticion): Promise<void> {
    await this.gestionar.quitar(ctxConContrasena(sesion));
  }
}
