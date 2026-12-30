import { Controller, Get, Header, HttpStatus, Inject, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { AccesoDePeticion } from '../../../compartido/dominio/acceso';
import { ApiErroresComunes } from '../../../compartido/presentacion/contrato/errores-comunes.decorador';
import { esquemaErrorApi } from '../../../compartido/presentacion/contrato/esquema-error-api';
import { ExcepcionPublica } from '../../../compartido/presentacion/filtros/excepcion-publica';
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
import { requiereContrasena } from '../../../compartido/presentacion/seguridad/requiere-contrasena';
import { SinContarUso } from '../../../compartido/presentacion/seguridad/sin-contar-uso.decorador';
import { solicitante } from '../../../compartido/presentacion/seguridad/solicitud';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { ConsultarCalendario } from '../aplicacion/consultar-calendario';
import {
  aRespuestaCalendario,
  type ConsultaCalendario,
  esquemaCalendario,
  esquemaVerCalendario,
  type RespuestaCalendario,
} from './esquemas-calendario';

/** Quién está en cada habitación de la sede activa, día por día (#85). */
@ApiTags('calendario')
@ApiErroresComunes()
@Requiere('reservas.gestionar')
@Controller({ path: 'calendario', version: '1' })
export class CalendarioController {
  constructor(@Inject(ConsultarCalendario) private readonly consultar: ConsultarCalendario) {}

  @PermitidoASoporte()
  @Get()
  @PermitidoConPin()
  // Con el calendario abierto la app lo relee sola.
  @SinContarUso()
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'calendario', topes: [[60, MINUTO]] })
  @ApiQuery({
    name: 'desde',
    type: String,
    required: false,
    description: 'AAAA-MM-DD. Sin él, hoy',
  })
  @ApiQuery({
    name: 'noches',
    required: false,
    schema: { type: 'integer', minimum: 1, maximum: 31, default: 14 },
  })
  @ApiOkResponse({
    description: 'Habitaciones con sus reservas. Con PIN, solo de ayer a 14 días',
    standardSchema: esquemaCalendario,
  })
  @ApiBadRequestResponse({ description: 'Fechas inválidas', standardSchema: esquemaErrorApi })
  async ver(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Query(new CuerpoValidado(esquemaVerCalendario)) { desde, noches }: ConsultaCalendario,
  ): Promise<RespuestaCalendario> {
    const conPin = sesion.metodo === 'pin';
    const leido = await this.consultar.ejecutar(
      solicitante(sesion, acceso),
      { desde: desde ?? null, noches },
      conPin,
    );
    if (leido.ok) return aRespuestaCalendario(leido.valor, conPin);
    if (leido.error === 'requiere-contrasena') throw requiereContrasena();
    const { codigo, mensaje } = leido.error;
    throw new ExcepcionPublica(HttpStatus.BAD_REQUEST, mensaje, {
      codigo,
      campos: { desde: mensaje },
    });
  }
}
