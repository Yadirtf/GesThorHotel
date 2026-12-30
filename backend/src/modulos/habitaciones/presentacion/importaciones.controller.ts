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
  ApiAcceptedResponse,
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { RELOJ, type Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { AccesoDePeticion } from '../../../compartido/dominio/acceso';
import { cuerpoOpenApi } from '../../../compartido/presentacion/contrato/cuerpo-openapi';
import { ApiErroresComunes } from '../../../compartido/presentacion/contrato/errores-comunes.decorador';
import {
  AccesoActual,
  Requiere,
  PermitidoASoporte,
} from '../../../compartido/presentacion/seguridad/autorizacion.decorador';
import { SinContarUso } from '../../../compartido/presentacion/seguridad/sin-contar-uso.decorador';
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
import { ConsultarImportacion } from '../aplicacion/consultar-importacion';
import { SolicitarImportacion } from '../aplicacion/solicitar-importacion';
import { importacionInexistente, valorDeImportacion } from './errores-importacion-http';
import { respuestaError } from './errores-inventario-http';
import {
  aRespuesta,
  type CuerpoSolicitarImportacion,
  esquemaImportacion,
  esquemaSolicitarImportacion,
  esquemaUltimaImportacion,
  type RespuestaImportacion,
  type RespuestaUltimaImportacion,
} from './esquemas-importacion';

const LIMITE_VER = { nombre: 'importaciones-ver', topes: [[60, MINUTO]] as const };

/** Carga de habitaciones desde Excel (#78). El archivo se lee en el dispositivo: aquí solo llegan sus filas. */
@ApiTags('habitaciones')
@ApiErroresComunes()
@Requiere('habitaciones.gestionar')
@Controller({ path: 'habitaciones/importaciones', version: '1' })
export class ImportacionesController {
  constructor(
    @Inject(SolicitarImportacion) private readonly solicitar: SolicitarImportacion,
    @Inject(ConsultarImportacion) private readonly consultar: ConsultarImportacion,
    @Inject(RELOJ) private readonly reloj: Reloj,
  ) {}

  @Post()
  @LimitePorCuenta({
    nombre: 'importaciones-crear',
    topes: [
      [6, MINUTO],
      [30, HORA],
    ],
  })
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiBody({ schema: cuerpoOpenApi(esquemaSolicitarImportacion) })
  @ApiAcceptedResponse({
    description: 'Las filas están bien y se crean en segundo plano (o como va, si se repite)',
    standardSchema: esquemaImportacion,
  })
  @ApiBadRequestResponse(respuestaError('Filas por corregir, marcadas una por una'))
  @ApiConflictResponse(respuestaError('Hay otra en curso, todas existen o el id ya se usó'))
  async crear(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Body(new CuerpoValidado(esquemaSolicitarImportacion)) cuerpo: CuerpoSolicitarImportacion,
  ): Promise<RespuestaImportacion> {
    const importacion = valorDeImportacion(
      await this.solicitar.ejecutar(solicitante(sesion, acceso), cuerpo),
    );
    return aRespuesta(importacion, this.reloj.ahora());
  }

  @PermitidoASoporte()
  @Get('ultima')
  @LimitePorCuenta({ ...LIMITE_VER })
  // La app la repite sola mientras termina: no cuenta como que alguien esté usando el equipo (ADR-0012).
  @SinContarUso()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({
    description: 'La más reciente de las últimas 24 horas en la sede, o null',
    standardSchema: esquemaUltimaImportacion,
  })
  async ultima(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
  ): Promise<RespuestaUltimaImportacion> {
    const importacion = await this.consultar.ultima(solicitante(sesion, acceso));
    return { importacion: importacion && aRespuesta(importacion, this.reloj.ahora()) };
  }

  @PermitidoASoporte()
  @Get(':importacionId')
  @LimitePorCuenta({ ...LIMITE_VER })
  // La app la repite sola mientras termina: no cuenta como que alguien esté usando el equipo (ADR-0012).
  @SinContarUso()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ description: 'En qué va la carga', standardSchema: esquemaImportacion })
  @ApiNotFoundResponse(respuestaError('No es una carga de la sede'))
  async ver(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('importacionId') importacionId: string,
  ): Promise<RespuestaImportacion> {
    const id = idDeRuta(importacionId, importacionInexistente);
    const importacion = valorDeImportacion(
      await this.consultar.ejecutar(solicitante(sesion, acceso), id),
    );
    return aRespuesta(importacion, this.reloj.ahora());
  }
}
