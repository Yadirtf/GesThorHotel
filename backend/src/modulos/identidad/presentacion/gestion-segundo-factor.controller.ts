import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Res,
} from '@nestjs/common';
import {
  ApiBody,
  ApiForbiddenResponse,
  ApiGoneResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnprocessableEntityResponse,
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
import { CambiarCelular } from '../aplicacion/cambiar-celular';
import { erroresGestion } from '../aplicacion/errores-gestion';
import { GestionarSegundoFactor } from '../aplicacion/gestionar-segundo-factor';
import { REPOSITORIO_PERFIL, type RepositorioPerfil } from '../aplicacion/puertos/perfil';
import { ctxConContrasena, ctxDe, excepcionDeGestion, exigir } from './errores-gestion-http';
import {
  type CuerpoConfirmarCambio,
  type CuerpoReautenticacion,
  credencialesDe,
  esquemaCambioIniciado,
  esquemaCodigosNuevos,
  esquemaConfirmarCambio,
  esquemaEstadoSegundoFactor,
  esquemaReautenticacion,
  type RespuestaEstadoSegundoFactor,
} from './esquemas-gestion';

const error = (description: string) => ({ description, standardSchema: esquemaErrorApi });

/**
 * Gestionar la verificación en dos pasos (#176). Con sesión: el token va en la cabecera, así que no aplica
 * CSRF. Lo que cambia algo pide contraseña y código otra vez; nada se guarda en caché.
 */
@ApiTags('cuenta')
@ApiErroresComunes()
@Controller({ path: 'cuenta/segundo-factor', version: '1' })
export class GestionSegundoFactorController {
  constructor(
    @Inject(GestionarSegundoFactor) private readonly gestionar: GestionarSegundoFactor,
    @Inject(CambiarCelular) private readonly cambiar: CambiarCelular,
    @Inject(REPOSITORIO_PERFIL) private readonly perfiles: RepositorioPerfil,
  ) {}

  @SoloSesion()
  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ description: 'Mi verificación', standardSchema: esquemaEstadoSegundoFactor })
  async estado(@SesionActual() sesion: SesionDePeticion): Promise<RespuestaEstadoSegundoFactor> {
    const e = await this.gestionar.estado(ctxDe(sesion));
    if (!e) throw excepcionDeGestion(erroresGestion.sinVerificacion());
    return { ...e, activadaEn: e.activadaEn?.toISOString() ?? null };
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @SoloSesion()
  @Post('codigos')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiBody({ schema: cuerpoOpenApi(esquemaReautenticacion) })
  @ApiOkResponse({ description: 'Códigos nuevos', standardSchema: esquemaCodigosNuevos })
  @ApiForbiddenResponse(error('La contraseña o el código no coinciden'))
  @ApiTooManyRequestsResponse(error('Demasiados intentos: esperar'))
  async regenerarCodigos(
    @SesionActual() sesion: SesionDePeticion,
    @Body(new CuerpoValidado(esquemaReautenticacion)) cuerpo: CuerpoReautenticacion,
    @Res({ passthrough: true }) respuesta: Response,
  ): Promise<{ codigosRecuperacion: string[] }> {
    const r = await this.gestionar.regenerarCodigos(
      ctxConContrasena(sesion),
      credencialesDe(cuerpo),
    );
    return { codigosRecuperacion: [...exigir(r, respuesta)] };
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @SoloSesion()
  @Post('cambio')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiBody({ schema: cuerpoOpenApi(esquemaReautenticacion) })
  @ApiOkResponse({
    description: 'Secreto del celular nuevo',
    standardSchema: esquemaCambioIniciado,
  })
  @ApiForbiddenResponse(error('La contraseña o el código no coinciden'))
  @ApiTooManyRequestsResponse(error('Demasiados intentos: esperar'))
  async iniciarCambio(
    @SesionActual() sesion: SesionDePeticion,
    @Body(new CuerpoValidado(esquemaReautenticacion)) cuerpo: CuerpoReautenticacion,
    @Res({ passthrough: true }) respuesta: Response,
  ) {
    const ctx = ctxConContrasena(sesion);
    const perfil = await this.perfiles.leer(sesion);
    if (!perfil) throw excepcionDeGestion(erroresGestion.sinVerificacion());
    const r = await this.cambiar.iniciar(ctx, credencialesDe(cuerpo), perfil.correo);
    const c = exigir(r, respuesta);
    return { desafio: c.desafio, venceEn: c.venceEn.toISOString(), secreto: c.secreto, uri: c.uri };
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @SoloSesion()
  @Post('cambio/confirmar')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Header('Cache-Control', 'no-store')
  @ApiBody({ schema: cuerpoOpenApi(esquemaConfirmarCambio) })
  @ApiNoContentResponse({ description: 'Celular nuevo conectado; las demás sesiones, cerradas' })
  @ApiUnprocessableEntityResponse(error('El código del celular nuevo no coincide'))
  @ApiGoneResponse(error('El cambio venció o se agotaron los intentos'))
  async confirmarCambio(
    @SesionActual() sesion: SesionDePeticion,
    @Body(new CuerpoValidado(esquemaConfirmarCambio)) cuerpo: CuerpoConfirmarCambio,
    @Res({ passthrough: true }) respuesta: Response,
  ): Promise<void> {
    exigir(
      await this.cambiar.confirmar(ctxConContrasena(sesion), cuerpo.desafio, cuerpo.codigo),
      respuesta,
    );
  }
}
