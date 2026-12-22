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
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import type { AccesoDePeticion } from '../../../compartido/dominio/acceso';
import { cuerpoOpenApi } from '../../../compartido/presentacion/contrato/cuerpo-openapi';
import { ApiErroresComunes } from '../../../compartido/presentacion/contrato/errores-comunes.decorador';
import { esquemaErrorApi } from '../../../compartido/presentacion/contrato/esquema-error-api';
import {
  AccesoActual,
  Requiere,
} from '../../../compartido/presentacion/seguridad/autorizacion.decorador';
import {
  SesionActual,
  type SesionDePeticion,
} from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import { idDeRuta } from '../../../compartido/presentacion/seguridad/solicitud';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { GestionarDispositivos } from '../aplicacion/gestionar-dispositivos';
import type { ContextoSede } from '../aplicacion/puertos/dispositivos';
import { leerCookieDispositivo, ponerCookieDispositivo } from './cookie-dispositivo';
import { dispositivoInexistente, exigirDispositivo } from './errores-dispositivos-http';
import {
  type CuerpoInscribirDispositivo,
  esquemaDispositivoInscrito,
  esquemaDispositivos,
  esquemaInscribirDispositivo,
  type RespuestaDispositivoInscrito,
  type RespuestaDispositivos,
} from './esquemas-dispositivos';
import { ctxDe } from './errores-gestion-http';
import { OrigenConfiableGuard } from './origen-confiable.guard';

const error = (description: string) => ({ description, standardSchema: esquemaErrorApi });
const enSede = (sesion: SesionDePeticion, acceso: AccesoDePeticion): ContextoSede => ({
  ...ctxDe(sesion),
  sedeId: acceso.sedeActivaId,
});

/** Los dispositivos compartidos de la sede activa (#203, ADR-0012). Inscribir pone una cookie: exige origen confiable. */
@ApiTags('dispositivos')
@ApiErroresComunes()
@Controller({ path: 'dispositivos', version: '1' })
export class DispositivosController {
  constructor(@Inject(GestionarDispositivos) private readonly gestionar: GestionarDispositivos) {}

  @Requiere('dispositivos.gestionar')
  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ description: 'Los vigentes de la sede', standardSchema: esquemaDispositivos })
  async deSede(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Req() peticion: Request,
  ): Promise<RespuestaDispositivos> {
    const lista = await this.gestionar.deSede(
      enSede(sesion, acceso),
      leerCookieDispositivo(peticion),
    );
    return {
      dispositivos: lista.map((d) => ({
        id: d.id,
        nombre: d.nombre,
        creadoEn: d.creadoEn.toISOString(),
        venceEn: d.venceEn.toISOString(),
        esEste: d.esEste,
      })),
    };
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Requiere('dispositivos.gestionar')
  @UseGuards(OrigenConfiableGuard)
  @Post()
  @Header('Cache-Control', 'no-store')
  @ApiBody({ schema: cuerpoOpenApi(esquemaInscribirDispositivo) })
  @ApiCreatedResponse({
    description: 'Este navegador quedó marcado por 90 días, también la sesión de quien lo marcó',
    standardSchema: esquemaDispositivoInscrito,
  })
  @ApiBadRequestResponse(error('Nombre inválido'))
  @ApiConflictResponse(error('Nombre repetido en la sede o tope de 20 alcanzado'))
  async inscribir(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Body(new CuerpoValidado(esquemaInscribirDispositivo)) cuerpo: CuerpoInscribirDispositivo,
    @Req() peticion: Request,
    @Res({ passthrough: true }) respuesta: Response,
  ): Promise<RespuestaDispositivoInscrito> {
    const { id, token, venceEn } = exigirDispositivo(
      await this.gestionar.inscribir(
        enSede(sesion, acceso),
        cuerpo.nombre,
        leerCookieDispositivo(peticion),
      ),
    );
    ponerCookieDispositivo(respuesta, token, venceEn);
    return { id, venceEn: venceEn.toISOString() };
  }

  @Requiere('dispositivos.gestionar')
  @Post(':dispositivoId/revocar')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({
    description: 'Ya no es compartido; sus sesiones se cierran, menos la de quien lo quita',
  })
  @ApiNotFoundResponse(error('No es un dispositivo de esta sede'))
  async quitar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('dispositivoId') dispositivoId: string,
  ): Promise<void> {
    const id = idDeRuta(dispositivoId, dispositivoInexistente);
    exigirDispositivo(await this.gestionar.quitar(enSede(sesion, acceso), id));
  }
}
