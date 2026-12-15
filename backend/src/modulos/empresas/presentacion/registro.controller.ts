import { Body, Controller, HttpCode, HttpStatus, Inject, Post, Req } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { cuerpoOpenApi } from '../../../compartido/presentacion/contrato/cuerpo-openapi';
import { esquemaErrorApi } from '../../../compartido/presentacion/contrato/esquema-error-api';
import { ApiErroresComunes } from '../../../compartido/presentacion/contrato/errores-comunes.decorador';
import { Publica } from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { RegistrarEmpresa } from '../aplicacion/registrar-empresa';
import { excepcionDeRegistro, excepcionRegistroCerrado } from './errores-registro';
import {
  type CuerpoSolicitudRegistro,
  type RespuestaRegistroCreado,
  aSolicitudRegistro,
  esquemaRegistroCreado,
  esquemaSolicitudRegistro,
} from './esquema-registro';

/** null cuando el registro está cerrado (REGISTRO_ABIERTO=no) o no hay base de datos. */
export const REGISTRAR_EMPRESA = Symbol('RegistrarEmpresa');

@ApiTags('empresas')
@ApiErroresComunes()
@Publica()
@Controller({ path: 'empresas', version: '1' })
export class RegistroController {
  constructor(@Inject(REGISTRAR_EMPRESA) private readonly registrar: RegistrarEmpresa | null) {}

  /** Crea la empresa, su primera sede y la cuenta del dueño. No abre sesión (ADR-0012). */
  @Throttle({ default: { limit: 5, ttl: 3_600_000 } })
  @Post('registro')
  @HttpCode(HttpStatus.CREATED)
  @ApiBody({ schema: cuerpoOpenApi(esquemaSolicitudRegistro) })
  @ApiCreatedResponse({ description: 'Empresa registrada', standardSchema: esquemaRegistroCreado })
  @ApiBadRequestResponse({ description: 'Datos inválidos', standardSchema: esquemaErrorApi })
  @ApiConflictResponse({
    description: 'El NIT o el correo ya existen',
    standardSchema: esquemaErrorApi,
  })
  @ApiForbiddenResponse({ description: 'Registro cerrado', standardSchema: esquemaErrorApi })
  @ApiServiceUnavailableResponse({
    description: 'Servicio saturado: reintentar',
    standardSchema: esquemaErrorApi,
  })
  async registro(
    @Body(new CuerpoValidado(esquemaSolicitudRegistro)) cuerpo: CuerpoSolicitudRegistro,
    @Req() peticion: Request,
  ): Promise<RespuestaRegistroCreado> {
    if (this.registrar === null) throw excepcionRegistroCerrado();
    const resultado = await this.registrar.ejecutar(aSolicitudRegistro(cuerpo, peticion.ip ?? ''));
    if (!resultado.ok) throw excepcionDeRegistro(resultado.error);
    return { empresaId: resultado.valor.empresaId, sedeId: resultado.valor.sedeId };
  }
}
