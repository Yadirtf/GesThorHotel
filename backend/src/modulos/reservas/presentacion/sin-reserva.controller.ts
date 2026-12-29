import { Body, Controller, Get, Header, Inject, Post, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import type { AccesoDePeticion } from '../../../compartido/dominio/acceso';
import { cuerpoOpenApi } from '../../../compartido/presentacion/contrato/cuerpo-openapi';
import { ApiErroresComunes } from '../../../compartido/presentacion/contrato/errores-comunes.decorador';
import { esquemaErrorApi } from '../../../compartido/presentacion/contrato/esquema-error-api';
import {
  AccesoActual,
  PermitidoConPin,
  Requiere,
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
import { solicitante } from '../../../compartido/presentacion/seguridad/solicitud';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { HabitacionesParaHoy } from '../aplicacion/habitaciones-para-hoy';
import { RecibirSinReserva } from '../aplicacion/recibir-sin-reserva';
import { valorDe } from './errores-reservas-http';
import { aRespuestaReserva, esquemaReserva, type RespuestaReserva } from './esquemas-reservas';
import {
  aRespuestaParaHoy,
  type ConsultaParaHoy,
  type CuerpoSinReserva,
  esquemaBuscarParaHoy,
  esquemaHabitacionesParaHoy,
  esquemaSinReserva,
  type RespuestaHabitacionesParaHoy,
} from './esquemas-sin-reserva';
import { TOPE_DE_VENTAS } from './tope-de-ventas';

/** Quien llega sin reserva: se elige la habitación, se vende y se entrega en un paso (#103). */
@ApiTags('reservas')
@ApiErroresComunes()
@Requiere('reservas.gestionar')
@ApiBadRequestResponse({
  description: 'Datos inválidos, o no entra hoy',
  standardSchema: esquemaErrorApi,
})
@Controller({ path: 'reservas/con-llegada', version: '1' })
export class SinReservaController {
  constructor(
    @Inject(HabitacionesParaHoy) private readonly paraHoy: HabitacionesParaHoy,
    @Inject(RecibirSinReserva) private readonly recibir: RecibirSinReserva,
  ) {}

  @Get()
  @PermitidoConPin()
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'reservas-para-hoy', topes: [[60, MINUTO]] })
  @ApiQuery({ name: 'entrada', type: String })
  @ApiQuery({ name: 'salida', type: String })
  @ApiQuery({ name: 'personas', type: String })
  @ApiOkResponse({
    description: 'Las libres esas noches. El precio lo dice la disponibilidad',
    standardSchema: esquemaHabitacionesParaHoy,
  })
  async habitaciones(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Query(new CuerpoValidado(esquemaBuscarParaHoy)) pedidas: ConsultaParaHoy,
  ): Promise<RespuestaHabitacionesParaHoy> {
    return aRespuestaParaHoy(
      valorDe(await this.paraHoy.ejecutar(solicitante(sesion, acceso), pedidas)),
    );
  }

  @Post()
  @PermitidoConPin()
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta(TOPE_DE_VENTAS)
  @ApiBody({ schema: cuerpoOpenApi(esquemaSinReserva) })
  @ApiCreatedResponse({
    description: 'La reserva, con su check-in hecho. El mismo pedido repetido devuelve la misma',
    standardSchema: esquemaReserva,
  })
  @ApiConflictResponse({
    description:
      'La habitación no está libre o lista, cambió el precio, el huésped o la empresa no se pueden usar, o el id es de otra reserva. No queda nada guardado',
    standardSchema: esquemaErrorApi,
  })
  async llego(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Body(new CuerpoValidado(esquemaSinReserva)) cuerpo: CuerpoSinReserva,
  ): Promise<RespuestaReserva> {
    const conPin = sesion.metodo === 'pin';
    if (conPin && cuerpo.companiaId !== null) throw requiereContrasena();
    return aRespuestaReserva(
      valorDe(await this.recibir.ejecutar(solicitante(sesion, acceso), cuerpo, conPin)),
      conPin,
    );
  }
}
