import { Body, Controller, Get, Header, HttpCode, HttpStatus, Inject, Put } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { AccesoDePeticion } from '../../../compartido/dominio/acceso';
import { cuerpoOpenApi } from '../../../compartido/presentacion/contrato/cuerpo-openapi';
import { ApiErroresComunes } from '../../../compartido/presentacion/contrato/errores-comunes.decorador';
import {
  AccesoActual,
  PermitidoConPin,
  Requiere,
  PermitidoASoporte,
} from '../../../compartido/presentacion/seguridad/autorizacion.decorador';
import {
  type SesionDePeticion,
  SesionActual,
} from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import {
  LimitePorCuenta,
  MINUTO,
} from '../../../compartido/presentacion/seguridad/limite-por-cuenta';
import { SinContarUso } from '../../../compartido/presentacion/seguridad/sin-contar-uso.decorador';
import { solicitante } from '../../../compartido/presentacion/seguridad/solicitud';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { ConsultarReparto } from '../aplicacion/consultar-reparto';
import { GuardarReparto } from '../aplicacion/guardar-reparto';
import { respuestaError, valorDe } from './errores-limpieza-http';
import {
  type CuerpoGuardarReparto,
  esquemaGuardarReparto,
  esquemaReparto,
  type RespuestaReparto,
} from './esquemas-limpieza';

/** Quién limpia cada habitación hoy en la sede activa (#89): lo decide quien lleva la limpieza. */
@ApiTags('limpieza')
@ApiErroresComunes()
@Requiere('limpieza.asignar')
@Controller({ path: 'limpieza/reparto', version: '1' })
export class RepartoController {
  constructor(
    @Inject(ConsultarReparto) private readonly consultar: ConsultarReparto,
    @Inject(GuardarReparto) private readonly guardar: GuardarReparto,
  ) {}

  @PermitidoASoporte()
  @Get()
  @PermitidoConPin()
  @SinContarUso()
  @LimitePorCuenta({ nombre: 'reparto-ver', topes: [[60, MINUTO]] })
  @Header('Cache-Control', 'private, no-cache')
  @ApiOkResponse({
    description: 'Habitaciones activas, quién las tiene hoy y quién puede recibirlas',
    standardSchema: esquemaReparto,
  })
  async ver(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
  ): Promise<RespuestaReparto> {
    const { fecha, pisos, personas, habitaciones } = await this.consultar.ejecutar(
      solicitante(sesion, acceso),
    );
    return { fecha, pisos: [...pisos], personas: [...personas], habitaciones: [...habitaciones] };
  }

  @Put()
  @PermitidoConPin()
  @LimitePorCuenta({ nombre: 'reparto-guardar', topes: [[30, MINUTO]] })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBody({ schema: cuerpoOpenApi(esquemaGuardarReparto) })
  @ApiNoContentResponse({ description: 'Quedó así (o ya lo estaba)' })
  @ApiBadRequestResponse(respuestaError('Reparto inválido'))
  @ApiConflictResponse(
    respuestaError('Es de otro día, alguien repartió antes, o una persona o habitación no está'),
  )
  async repartir(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Body(new CuerpoValidado(esquemaGuardarReparto)) cuerpo: CuerpoGuardarReparto,
  ): Promise<void> {
    valorDe(await this.guardar.ejecutar(solicitante(sesion, acceso), cuerpo));
  }
}
