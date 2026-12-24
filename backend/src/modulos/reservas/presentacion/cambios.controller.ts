import { Body, Controller, Get, Header, Inject, Param, Put, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiNotFoundResponse,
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
  HORA,
  LimitePorCuenta,
  MINUTO,
} from '../../../compartido/presentacion/seguridad/limite-por-cuenta';
import { requiereContrasena } from '../../../compartido/presentacion/seguridad/requiere-contrasena';
import { idDeRuta, solicitante } from '../../../compartido/presentacion/seguridad/solicitud';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { CambiarEstadia } from '../aplicacion/cambiar-estadia';
import { errorReserva } from '../dominio/errores-reserva';
import { valorDe } from './errores-reservas-http';
import {
  aRespuestaCotizacion,
  type ConsultaCotizarCambio,
  type CuerpoCambiarEstadia,
  esquemaCambiarEstadia,
  esquemaCotizacionCambio,
  esquemaCotizarCambio,
  type RespuestaCotizacionCambio,
} from './esquemas-cambios';
import { aRespuestaReserva, esquemaReserva, type RespuestaReserva } from './esquemas-reservas';

const NO_SE_PUEDE =
  'Está ocupada, no caben, no está disponible, alguien la cambió, cambió el precio o la reserva no lo admite';
const noEncontrada = (): never =>
  valorDe({ ok: false, error: errorReserva('reserva.no_encontrada') });

/** Mover una reserva de habitación o cambiarle las fechas (#85). */
@ApiTags('reservas')
@ApiErroresComunes()
@Requiere('reservas.gestionar')
@ApiNotFoundResponse({
  description: 'No hay esa reserva en la sede',
  standardSchema: esquemaErrorApi,
})
@ApiBadRequestResponse({ description: 'Datos inválidos', standardSchema: esquemaErrorApi })
@ApiConflictResponse({ description: NO_SE_PUEDE, standardSchema: esquemaErrorApi })
@Controller({ path: 'reservas', version: '1' })
export class CambiosController {
  constructor(@Inject(CambiarEstadia) private readonly cambios: CambiarEstadia) {}

  @Get(':reservaId/cambio')
  @PermitidoConPin()
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'reservas-cotizar-cambio', topes: [[60, MINUTO]] })
  @ApiQuery({ name: 'habitacionId', type: String })
  @ApiQuery({ name: 'entrada', type: String, description: 'AAAA-MM-DD' })
  @ApiQuery({ name: 'salida', type: String, description: 'AAAA-MM-DD' })
  @ApiOkResponse({
    description: 'Cómo quedaría. No guarda nada',
    standardSchema: esquemaCotizacionCambio,
  })
  async cotizar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('reservaId') reservaId: string,
    @Query(new CuerpoValidado(esquemaCotizarCambio)) pedido: ConsultaCotizarCambio,
  ): Promise<RespuestaCotizacionCambio> {
    return aRespuestaCotizacion(
      valorDe(
        await this.cambios.cotizar(
          solicitante(sesion, acceso),
          idDeRuta(reservaId, noEncontrada),
          pedido,
          sesion.metodo === 'pin',
        ),
      ),
    );
  }

  @Put(':reservaId/estadia')
  @PermitidoConPin()
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({
    nombre: 'reservas-cambiar',
    topes: [
      [30, MINUTO],
      [300, HORA],
    ],
  })
  @ApiBody({ schema: cuerpoOpenApi(esquemaCambiarEstadia) })
  @ApiOkResponse({
    description: 'Como quedó. Repetirlo no cambia nada. Con PIN no se puede bajar el total',
    standardSchema: esquemaReserva,
  })
  async cambiar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('reservaId') reservaId: string,
    @Body(new CuerpoValidado(esquemaCambiarEstadia)) cuerpo: CuerpoCambiarEstadia,
  ): Promise<RespuestaReserva> {
    const conPin = sesion.metodo === 'pin';
    const cambiada = await this.cambios.ejecutar(
      solicitante(sesion, acceso),
      { ...cuerpo, reservaId: idDeRuta(reservaId, noEncontrada) },
      conPin,
    );
    if (cambiada.ok) return aRespuestaReserva(cambiada.valor, conPin);
    const { error } = cambiada;
    if (error === 'requiere-contrasena') throw requiereContrasena();
    return valorDe({ ok: false, error });
  }
}
