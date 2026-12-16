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
  ApiNoContentResponse,
  ApiOkResponse,
  ApiResponse,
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
import {
  Publica,
  type SesionDePeticion,
  SesionActual,
} from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import { SoloSesion } from '../../../compartido/presentacion/seguridad/autorizacion.decorador';
import { prefijoIp } from '../../../compartido/presentacion/red/prefijo-ip';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { CerrarSesion } from '../aplicacion/cerrar-sesion';
import type { ErrorSesion } from '../aplicacion/errores-sesion';
import { IniciarSesion, type SesionIniciada } from '../aplicacion/iniciar-sesion';
import { REPOSITORIO_PERFIL, type RepositorioPerfil } from '../aplicacion/puertos/perfil';
import { RenovarSesion } from '../aplicacion/renovar-sesion';
import { borrarCookieSesion, leerCookieSesion, ponerCookieSesion } from './cookie-sesion';
import { excepcionDeSesion } from './errores-sesion-http';
import {
  type CuerpoInicioSesion,
  esquemaInicioSesion,
  esquemaPerfil,
  esquemaSesionAbierta,
  type RespuestaPerfil,
  type RespuestaSesionAbierta,
} from './esquemas-sesion';
import { OrigenConfiableGuard } from './origen-confiable.guard';

/** Respuestas con tokens o datos personales: ningún caché intermedio ni del navegador las guarda. */
const SIN_CACHE = 'no-store';

const error = (descripcion: string) => ({
  description: descripcion,
  standardSchema: esquemaErrorApi,
});

/** Iniciar, renovar y cerrar sesión (#59, ADR-0012). Las tres usan la cookie: exigen origen confiable. */
@ApiTags('sesion')
@ApiErroresComunes()
@Controller({ path: 'sesion', version: '1' })
export class SesionController {
  constructor(
    @Inject(IniciarSesion) private readonly iniciar: IniciarSesion,
    @Inject(RenovarSesion) private readonly renovar: RenovarSesion,
    @Inject(CerrarSesion) private readonly cerrar: CerrarSesion,
    @Inject(REPOSITORIO_PERFIL) private readonly perfiles: RepositorioPerfil,
  ) {}

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Publica()
  @UseGuards(OrigenConfiableGuard)
  @Post()
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', SIN_CACHE)
  @ApiBody({ schema: cuerpoOpenApi(esquemaInicioSesion) })
  @ApiOkResponse({ description: 'Sesión abierta', standardSchema: esquemaSesionAbierta })
  @ApiUnauthorizedResponse(error('Correo o contraseña equivocados'))
  @ApiForbiddenResponse(error('Acceso desactivado u origen no permitido'))
  @ApiConflictResponse(error('Debe elegir empresa'))
  @ApiTooManyRequestsResponse(error('Demasiados intentos'))
  @ApiResponse({ status: 428, ...error('Debe resolver el reto de Turnstile') })
  @ApiServiceUnavailableResponse(error('Servicio saturado o sin configurar: reintentar'))
  async entrar(
    @Body(new CuerpoValidado(esquemaInicioSesion)) cuerpo: CuerpoInicioSesion,
    @Req() peticion: Request,
    @Res({ passthrough: true }) respuesta: Response,
  ): Promise<RespuestaSesionAbierta> {
    const resultado = await this.iniciar.ejecutar({
      identificador: cuerpo.identificador ?? cuerpo.correo ?? '',
      contrasena: cuerpo.contrasena,
      empresaId: cuerpo.empresaId ?? null,
      ip: prefijoIp(peticion.ip ?? '', 'limite'),
      ipAproximada: prefijoIp(peticion.ip ?? '', 'guardar'),
      ipCliente: peticion.ip ?? '',
      verificacionHumana: cuerpo.verificacionHumana ?? null,
      agente: peticion.headers['user-agent'] ?? '',
      refreshAnterior: leerCookieSesion(peticion),
    });
    return entregar(resultado, respuesta);
  }

  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Publica()
  @UseGuards(OrigenConfiableGuard)
  @Post('renovar')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', SIN_CACHE)
  @ApiOkResponse({ description: 'Sesión renovada', standardSchema: esquemaSesionAbierta })
  @ApiUnauthorizedResponse(error('Sin sesión o sesión terminada'))
  @ApiConflictResponse(error('Otra pestaña la acaba de renovar: reintentar'))
  async renovarSesion(
    @Req() peticion: Request,
    @Res({ passthrough: true }) respuesta: Response,
  ): Promise<RespuestaSesionAbierta> {
    return entregar(await this.renovar.ejecutar(leerCookieSesion(peticion)), respuesta);
  }

  @Publica()
  @UseGuards(OrigenConfiableGuard)
  @Post('cerrar')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Sesión cerrada en el servidor' })
  async cerrarSesion(
    @Req() peticion: Request,
    @Res({ passthrough: true }) respuesta: Response,
  ): Promise<void> {
    await this.cerrar.ejecutar(leerCookieSesion(peticion));
    borrarCookieSesion(respuesta);
  }

  @SoloSesion()
  @Get('yo')
  @Header('Cache-Control', SIN_CACHE)
  @ApiOkResponse({ description: 'Quién tiene la sesión', standardSchema: esquemaPerfil })
  async yo(@SesionActual() sesion: SesionDePeticion): Promise<RespuestaPerfil> {
    const perfil = await this.perfiles.leer(sesion);
    if (!perfil)
      throw excepcionDeSesion({ codigo: 'sesion.invalida', mensaje: 'Tu sesión terminó' });
    return perfil;
  }
}

function entregar(
  resultado: Awaited<ReturnType<IniciarSesion['ejecutar']>>,
  respuesta: Response,
): RespuestaSesionAbierta {
  if (!resultado.ok) {
    if (resultado.error.codigo === 'sesion.invalida') borrarCookieSesion(respuesta);
    if (resultado.error.segundos)
      respuesta.setHeader('Retry-After', String(resultado.error.segundos));
    throw excepcionDeSesion(resultado.error satisfies ErrorSesion);
  }
  const sesion: SesionIniciada = resultado.valor;
  ponerCookieSesion(respuesta, sesion.refresh);
  return { tokenAcceso: sesion.acceso.token, venceEn: sesion.acceso.venceEn.toISOString() };
}
