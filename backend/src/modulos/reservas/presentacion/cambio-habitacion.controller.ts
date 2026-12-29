import { Body, Controller, Get, Header, Inject, Param, Put } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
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
  HORA,
  LimitePorCuenta,
  MINUTO,
} from '../../../compartido/presentacion/seguridad/limite-por-cuenta';
import { idDeRuta, solicitante } from '../../../compartido/presentacion/seguridad/solicitud';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { CambiarHabitacion } from '../aplicacion/cambiar-habitacion';
import { PrepararCambioHabitacion } from '../aplicacion/preparar-cambio-habitacion';
import { errorReserva } from '../dominio/errores-reserva';
import { valorDe } from './errores-reservas-http';
import {
  aRespuestaPreparacionCambio,
  type CuerpoCambiarHabitacion,
  esquemaCambiarHabitacion,
  esquemaPreparacionCambio,
  type RespuestaPreparacionCambio,
} from './esquemas-cambio-habitacion';
import { aRespuestaReserva, esquemaReserva, type RespuestaReserva } from './esquemas-reservas';

const noEncontrada = (): never =>
  valorDe({ ok: false, error: errorReserva('reserva.no_encontrada') });

/** Cambiar de habitación con el huésped adentro (#103). */
@ApiTags('reservas')
@ApiErroresComunes()
@Requiere('reservas.gestionar')
@ApiNotFoundResponse({
  description: 'No hay esa reserva en la sede',
  standardSchema: esquemaErrorApi,
})
@Controller({ path: 'reservas/:reservaId/habitacion', version: '1' })
export class CambioHabitacionController {
  constructor(
    @Inject(PrepararCambioHabitacion) private readonly preparar: PrepararCambioHabitacion,
    @Inject(CambiarHabitacion) private readonly cambios: CambiarHabitacion,
  ) {}

  @Get()
  @PermitidoConPin()
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'reservas-ver-habitaciones', topes: [[60, MINUTO]] })
  @ApiOkResponse({
    description: 'Dónde está y a cuáles puede pasar desde hoy',
    standardSchema: esquemaPreparacionCambio,
  })
  @ApiConflictResponse({
    description: 'No tiene check-in, ya salió o se va hoy',
    standardSchema: esquemaErrorApi,
  })
  async ver(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('reservaId') reservaId: string,
  ): Promise<RespuestaPreparacionCambio> {
    const conPin = sesion.metodo === 'pin';
    const id = idDeRuta(reservaId, noEncontrada);
    const lista = await this.preparar.ejecutar(solicitante(sesion, acceso), id, conPin);
    return aRespuestaPreparacionCambio(valorDe(lista), conPin);
  }

  @Put()
  @PermitidoConPin()
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({
    nombre: 'reservas-cambiar-habitacion',
    topes: [
      [30, MINUTO],
      [300, HORA],
    ],
  })
  @ApiBody({ schema: cuerpoOpenApi(esquemaCambiarHabitacion) })
  @ApiOkResponse({
    description: 'La reserva, por el mismo precio. Repetirlo no cambia nada',
    standardSchema: esquemaReserva,
  })
  @ApiBadRequestResponse({ description: 'Datos inválidos', standardSchema: esquemaErrorApi })
  @ApiConflictResponse({
    description:
      'No tiene check-in, se va hoy, alguien la cambió, o la habitación está ocupada, no está lista o no caben',
    standardSchema: esquemaErrorApi,
  })
  async cambiar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('reservaId') reservaId: string,
    @Body(new CuerpoValidado(esquemaCambiarHabitacion)) cuerpo: CuerpoCambiarHabitacion,
  ): Promise<RespuestaReserva> {
    const conPin = sesion.metodo === 'pin';
    const pedido = { ...cuerpo, reservaId: idDeRuta(reservaId, noEncontrada) };
    return aRespuestaReserva(
      valorDe(await this.cambios.ejecutar(solicitante(sesion, acceso), pedido, conPin)),
      conPin,
    );
  }
}
