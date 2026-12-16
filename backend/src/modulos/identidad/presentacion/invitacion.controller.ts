import {
  Body,
  Controller,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiGoneResponse,
  ApiOkResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { cuerpoOpenApi } from '../../../compartido/presentacion/contrato/cuerpo-openapi';
import { ApiErroresComunes } from '../../../compartido/presentacion/contrato/errores-comunes.decorador';
import { esquemaErrorApi } from '../../../compartido/presentacion/contrato/esquema-error-api';
import { Publica } from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import { prefijoIp } from '../../../compartido/presentacion/red/prefijo-ip';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { AceptarInvitacion } from '../aplicacion/aceptar-invitacion';
import { excepcionDeInvitacion } from './errores-invitacion-http';
import {
  type CuerpoAceptarInvitacion,
  type CuerpoConsultarInvitacion,
  esquemaAceptarInvitacion,
  esquemaConsultarInvitacion,
  esquemaInvitacionAceptada,
  esquemaVistaInvitacion,
  type RespuestaInvitacionAceptada,
  type RespuestaVistaInvitacion,
} from './esquemas-invitacion';
import { OrigenConfiableGuard } from './origen-confiable.guard';

const error = (description: string) => ({ description, standardSchema: esquemaErrorApi });

/**
 * El enlace de invitación (#61 parte B), sin sesión. Solo desde la app (origen confiable) y con límite por IP:
 * el token de 256 bits no se adivina, pero tampoco se deja probar a ráfagas.
 */
@ApiTags('invitaciones')
@ApiErroresComunes()
@Controller({ path: 'invitaciones', version: '1' })
export class InvitacionController {
  constructor(@Inject(AceptarInvitacion) private readonly invitacion: AceptarInvitacion) {}

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Publica()
  @UseGuards(OrigenConfiableGuard)
  @Post('consultar')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiBody({ schema: cuerpoOpenApi(esquemaConsultarInvitacion) })
  @ApiOkResponse({
    description: 'A qué hotel invita y con qué usuario',
    standardSchema: esquemaVistaInvitacion,
  })
  @ApiGoneResponse(error('El enlace no sirve: venció, se usó, lo anularon o no existe'))
  async consultar(
    @Body(new CuerpoValidado(esquemaConsultarInvitacion)) cuerpo: CuerpoConsultarInvitacion,
  ): Promise<RespuestaVistaInvitacion> {
    const r = await this.invitacion.consultar(cuerpo.token);
    if (!r.ok) throw excepcionDeInvitacion(r.error);
    return {
      ...r.valor,
      venceEn: r.valor.venceEn.toISOString(),
      roles: r.valor.roles.map((x) => ({ ...x })),
    };
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Publica()
  @UseGuards(OrigenConfiableGuard)
  @Post('aceptar')
  @HttpCode(HttpStatus.CREATED)
  @Header('Cache-Control', 'no-store')
  @ApiBody({ schema: cuerpoOpenApi(esquemaAceptarInvitacion) })
  @ApiCreatedResponse({
    description: 'Ya es parte del equipo',
    standardSchema: esquemaInvitacionAceptada,
  })
  @ApiGoneResponse(error('El enlace no sirve'))
  @ApiConflictResponse(error('Ya es parte de este hotel'))
  @ApiUnauthorizedResponse(error('Correo o usuario y contraseña equivocados'))
  @ApiUnprocessableEntityResponse(error('Nombre o contraseña que no cumplen'))
  @ApiTooManyRequestsResponse(error('Demasiados intentos'))
  async aceptar(
    @Body(new CuerpoValidado(esquemaAceptarInvitacion)) cuerpo: CuerpoAceptarInvitacion,
    @Req() peticion: Request,
  ): Promise<RespuestaInvitacionAceptada> {
    const r = await this.invitacion.aceptar(
      cuerpo.tipo === 'nueva'
        ? cuerpo
        : {
            tipo: 'existente',
            token: cuerpo.token,
            identificador: cuerpo.identificador,
            contrasena: cuerpo.contrasena,
            ip: prefijoIp(peticion.ip ?? '', 'limite'),
            ipCliente: peticion.ip ?? '',
            verificacionHumana: cuerpo.verificacionHumana ?? null,
          },
    );
    if (!r.ok) throw excepcionDeInvitacion(r.error);
    return { usuario: r.valor.usuario };
  }
}
