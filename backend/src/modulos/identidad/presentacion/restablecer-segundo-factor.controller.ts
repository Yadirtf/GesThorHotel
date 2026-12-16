import { Body, Controller, HttpCode, HttpStatus, Inject, Param, Post, Res } from '@nestjs/common';
import {
  ApiBody,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { cuerpoOpenApi } from '../../../compartido/presentacion/contrato/cuerpo-openapi';
import { ApiErroresComunes } from '../../../compartido/presentacion/contrato/errores-comunes.decorador';
import { esquemaErrorApi } from '../../../compartido/presentacion/contrato/esquema-error-api';
import { Requiere } from '../../../compartido/presentacion/seguridad/autorizacion.decorador';
import {
  SesionActual,
  type SesionDePeticion,
} from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { erroresGestion } from '../aplicacion/errores-gestion';
import { GestionarSegundoFactor } from '../aplicacion/gestionar-segundo-factor';
import { ctxDe, excepcionDeGestion, exigir } from './errores-gestion-http';
import {
  type CuerpoReautenticacion,
  credencialesDe,
  esquemaReautenticacion,
} from './esquemas-gestion';

const error = (description: string) => ({ description, standardSchema: esquemaErrorApi });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Un dueño restablece la verificación de alguien de su hotel que perdió su celular y sus códigos (#176). Vive
 * en identidad porque solo este módulo usa la conexión de sesiones; el permiso lo tiene solo el dueño.
 */
@ApiTags('equipo')
@ApiErroresComunes()
@Controller({ path: 'equipo', version: '1' })
export class RestablecerSegundoFactorController {
  constructor(@Inject(GestionarSegundoFactor) private readonly gestionar: GestionarSegundoFactor) {}

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Requiere('equipo.restablecer_verificacion')
  @Post(':miembroId/segundo-factor/restablecer')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBody({ schema: cuerpoOpenApi(esquemaReautenticacion) })
  @ApiNoContentResponse({ description: 'Verificación restablecida; sus sesiones, cerradas' })
  @ApiForbiddenResponse(error('La contraseña o el código no coinciden, o no es dueño'))
  @ApiNotFoundResponse(error('No está en el equipo'))
  @ApiConflictResponse(error('Es uno mismo, pertenece a otra empresa o no tiene verificación'))
  @ApiTooManyRequestsResponse(error('Demasiados intentos: esperar'))
  async restablecer(
    @SesionActual() sesion: SesionDePeticion,
    @Param('miembroId') miembroId: string,
    @Body(new CuerpoValidado(esquemaReautenticacion)) cuerpo: CuerpoReautenticacion,
    @Res({ passthrough: true }) respuesta: Response,
  ): Promise<void> {
    if (!UUID.test(miembroId)) throw excepcionDeGestion(erroresGestion.noEncontrado());
    const r = await this.gestionar.restablecer(
      ctxDe(sesion),
      miembroId.toLowerCase(),
      credencialesDe(cuerpo),
    );
    exigir(r, respuesta);
  }
}
