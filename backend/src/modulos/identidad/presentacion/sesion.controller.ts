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
import {
  VERIFICADOR_OPERADOR,
  type VerificadorOperador,
} from '../../../compartido/aplicacion/puertos/verificador-operador';
import { cuerpoOpenApi } from '../../../compartido/presentacion/contrato/cuerpo-openapi';
import { ApiErroresComunes } from '../../../compartido/presentacion/contrato/errores-comunes.decorador';
import { esquemaErrorApi } from '../../../compartido/presentacion/contrato/esquema-error-api';
import {
  Publica,
  type SesionDePeticion,
  SesionActual,
} from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import {
  PermitidoConPin,
  SoloSesion,
} from '../../../compartido/presentacion/seguridad/autorizacion.decorador';
import { SinContarUso } from '../../../compartido/presentacion/seguridad/sin-contar-uso.decorador';
import { prefijoIp } from '../../../compartido/presentacion/red/prefijo-ip';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { CerrarSesion } from '../aplicacion/cerrar-sesion';
import { IniciarSesion, type InicioSesion } from '../aplicacion/iniciar-sesion';
import { REPOSITORIO_PERFIL, type RepositorioPerfil } from '../aplicacion/puertos/perfil';
import { RenovarSesion } from '../aplicacion/renovar-sesion';
import { leerCookieDispositivo } from './cookie-dispositivo';
import { borrarCookieSesion, leerCookieSesion } from './cookie-sesion';
import { entregarSesion, exigirExito } from './entregar-sesion';
import { excepcionDeSesion } from './errores-sesion-http';
import {
  type CuerpoInicioSesion,
  esquemaInicioSesion,
  esquemaPerfil,
  esquemaRespuestaInicio,
  esquemaSesionAbierta,
  type RespuestaInicioSesion,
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
    @Inject(VERIFICADOR_OPERADOR) private readonly operadores: VerificadorOperador,
  ) {}

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Publica()
  @UseGuards(OrigenConfiableGuard)
  @Post()
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', SIN_CACHE)
  @ApiBody({ schema: cuerpoOpenApi(esquemaInicioSesion) })
  @ApiOkResponse({
    description: 'Sesión abierta, o el desafío del código si la cuenta debe darlo',
    standardSchema: esquemaRespuestaInicio,
  })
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
  ): Promise<RespuestaInicioSesion> {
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
      dispositivo: leerCookieDispositivo(peticion),
    });
    return respuestaInicio(exigirExito(resultado, respuesta), respuesta);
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
    const renovada = await this.renovar.ejecutar(leerCookieSesion(peticion));
    return entregarSesion(exigirExito(renovada, respuesta), respuesta);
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

  /** La app la llama al renovar sola: el token nuevo llegó, así que la cookie anterior deja de servir (ADR-0040). */
  @SoloSesion()
  @PermitidoConPin()
  @SinContarUso()
  @Post('confirmar')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'El token recién renovado llegó' })
  confirmar(): void {
    // Todo lo hace la guarda al comprobar la sesión del token.
  }

  @SoloSesion()
  @PermitidoConPin()
  @Get('yo')
  @Header('Cache-Control', SIN_CACHE)
  @ApiOkResponse({ description: 'Quién tiene la sesión', standardSchema: esquemaPerfil })
  async yo(@SesionActual() sesion: SesionDePeticion): Promise<RespuestaPerfil> {
    // Solo puede serlo quien dio el código en su propio equipo: a los demás no se les hace esperar otra consulta.
    const puedeSerOperador = sesion.metodo === 'otp' && sesion.dispositivo === null;
    const [perfil, operador] = await Promise.all([
      this.perfiles.leer(sesion),
      puedeSerOperador && this.operadores.esOperador(sesion),
    ]);
    if (!perfil)
      throw excepcionDeSesion({ codigo: 'sesion.invalida', mensaje: 'Tu sesión terminó' });
    return {
      ...perfil,
      dispositivo: sesion.dispositivo,
      conPin: sesion.metodo === 'pin',
      operador,
    };
  }
}

/** Respuesta de entrar: la sesión o el siguiente paso, el código (#62). */
function respuestaInicio(inicio: InicioSesion, respuesta: Response): RespuestaInicioSesion {
  if (inicio.tipo === 'abierta') return { estado: 'abierta', ...entregarSesion(inicio, respuesta) };
  const venceEn = inicio.venceEn.toISOString();
  if (inicio.tipo === 'segundo-factor') {
    return { estado: 'segundo-factor', desafio: inicio.desafio, venceEn };
  }
  const { desafio, secreto, uri } = inicio;
  return { estado: 'inscribir-segundo-factor', desafio, venceEn, secreto, uri };
}
