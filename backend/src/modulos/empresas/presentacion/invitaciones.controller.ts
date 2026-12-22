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
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { AccesoDePeticion } from '../../../compartido/dominio/acceso';
import { retiraEn } from '../dominio/invitacion';
import { cuerpoOpenApi } from '../../../compartido/presentacion/contrato/cuerpo-openapi';
import { ApiErroresComunes } from '../../../compartido/presentacion/contrato/errores-comunes.decorador';
import { esquemaErrorApi } from '../../../compartido/presentacion/contrato/esquema-error-api';
import {
  AccesoActual,
  Requiere,
} from '../../../compartido/presentacion/seguridad/autorizacion.decorador';
import {
  type SesionDePeticion,
  SesionActual,
} from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { type EnlaceInvitacion, GestionarInvitaciones } from '../aplicacion/gestionar-invitaciones';
import { excepcionDeEquipo, invitacionInexistente } from './errores-equipo';
import {
  type CuerpoInvitar,
  esquemaEnlaceInvitacion,
  esquemaInvitaciones,
  esquemaInvitar,
  type RespuestaEnlace,
  type RespuestaInvitaciones,
} from './esquemas-invitaciones';
import { idDeRuta, solicitante } from '../../../compartido/presentacion/seguridad/solicitud';

const error = (description: string) => ({ description, standardSchema: esquemaErrorApi });
const idInvitacion = (valor: string) => idDeRuta(valor, invitacionInexistente);
const aEnlace = (e: EnlaceInvitacion): RespuestaEnlace => ({
  ...e,
  venceEn: e.venceEn.toISOString(),
});

/**
 * Invitaciones al equipo (#61 parte B, ADR-0013). Las respuestas con token no se guardan en ningún caché: el
 * enlace vale como una llave hasta que se usa o vence.
 */
@ApiTags('equipo')
@ApiErroresComunes()
@Controller({ path: 'equipo/invitaciones', version: '1' })
export class InvitacionesController {
  constructor(@Inject(GestionarInvitaciones) private readonly gestionar: GestionarInvitaciones) {}

  @Requiere('equipo.gestionar')
  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ description: 'Invitaciones sin aceptar', standardSchema: esquemaInvitaciones })
  async pendientes(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
  ): Promise<RespuestaInvitaciones> {
    const ahora = Date.now();
    const lista = await this.gestionar.pendientes(solicitante(sesion, acceso));
    return {
      invitaciones: lista.map((i) => ({
        invitacionId: i.id,
        nombre: i.nombre,
        usuario: i.usuario,
        roles: [...i.roles],
        venceEn: i.venceEn.toISOString(),
        vencida: i.venceEn.getTime() <= ahora,
        retiraEn: retiraEn(i.venceEn).toISOString(),
      })),
    };
  }

  @Requiere('equipo.gestionar')
  @Post()
  @Header('Cache-Control', 'no-store')
  @ApiBody({ schema: cuerpoOpenApi(esquemaInvitar) })
  @ApiCreatedResponse({
    description: 'Enlace para compartir',
    standardSchema: esquemaEnlaceInvitacion,
  })
  @ApiConflictResponse(error('Demasiadas invitaciones sin aceptar'))
  async invitar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Body(new CuerpoValidado(esquemaInvitar)) cuerpo: CuerpoInvitar,
  ): Promise<RespuestaEnlace> {
    const r = await this.gestionar.invitar(solicitante(sesion, acceso), {
      nombre: cuerpo.nombre,
      roles: cuerpo.roles.map((x) => ({ sedeId: x.sedeId.toLowerCase(), rol: x.rol })),
    });
    if (!r.ok) throw excepcionDeEquipo(r.error);
    return aEnlace(r.valor);
  }

  @Requiere('equipo.gestionar')
  @Post(':invitacionId/reenviar')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({
    description: 'Enlace nuevo; el anterior deja de servir',
    standardSchema: esquemaEnlaceInvitacion,
  })
  @ApiNotFoundResponse(error('No existe o no es de tu alcance'))
  @ApiConflictResponse(error('Ya se aceptó o anuló, o se generaron demasiados enlaces'))
  async reenviar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('invitacionId') invitacionId: string,
  ): Promise<RespuestaEnlace> {
    const r = await this.gestionar.reenviar(
      solicitante(sesion, acceso),
      idInvitacion(invitacionId),
    );
    if (!r.ok) throw excepcionDeEquipo(r.error);
    return aEnlace(r.valor);
  }

  @Requiere('equipo.gestionar')
  @Post(':invitacionId/anular')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNotFoundResponse(error('No existe o no es de tu alcance'))
  @ApiConflictResponse(error('Ya se aceptó o anuló'))
  async anular(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('invitacionId') invitacionId: string,
  ): Promise<void> {
    const r = await this.gestionar.anular(solicitante(sesion, acceso), idInvitacion(invitacionId));
    if (!r.ok) throw excepcionDeEquipo(r.error);
  }
}
