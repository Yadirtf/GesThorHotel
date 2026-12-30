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
  PermitidoASoporte,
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
import { CancelarReserva } from '../aplicacion/cancelar-reserva';
import { ConsultarReservas } from '../aplicacion/consultar-reservas';
import { errorReserva } from '../dominio/errores-reserva';
import { leerNumeroDeReserva } from './numero-de-reserva';
import { valorDe } from './errores-reservas-http';
import {
  aRespuestaReserva,
  type CuerpoCancelar,
  esquemaCancelar,
  esquemaCostoCancelar,
  esquemaReserva,
  type RespuestaCostoCancelar,
  type RespuestaReserva,
} from './esquemas-reservas';

const noEncontrada = (): never =>
  valorDe({ ok: false, error: errorReserva('reserva.no_encontrada') });

/** Encontrar una reserva por su número y cancelarla o marcar que no llegó (#95). */
@ApiTags('reservas')
@ApiErroresComunes()
@Requiere('reservas.gestionar')
@ApiNotFoundResponse({
  description: 'No hay esa reserva en la sede',
  standardSchema: esquemaErrorApi,
})
@Controller({ path: 'reservas', version: '1' })
export class CancelacionesController {
  constructor(
    @Inject(CancelarReserva) private readonly cancelar: CancelarReserva,
    @Inject(ConsultarReservas) private readonly consultar: ConsultarReservas,
  ) {}

  @PermitidoASoporte()
  @Get('numero/:numero')
  @PermitidoConPin()
  @Header('Cache-Control', 'no-store')
  // Los números son seguidos: el tope no deja recorrerlos para armar una lista de huéspedes.
  @LimitePorCuenta({
    nombre: 'reservas-numero',
    topes: [
      [15, MINUTO],
      [60, HORA],
    ],
  })
  @ApiOkResponse({
    description: 'La de ese número. Con PIN, solo si sigue en pie y no ha terminado',
    standardSchema: esquemaReserva,
  })
  async porNumero(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('numero') crudo: string,
  ): Promise<RespuestaReserva> {
    const numero = leerNumeroDeReserva(crudo) ?? noEncontrada();
    const conPin = sesion.metodo === 'pin';
    const encontrada = await this.consultar.porNumero(solicitante(sesion, acceso), numero, conPin);
    return aRespuestaReserva(valorDe(encontrada), conPin);
  }

  @Get(':reservaId/cancelacion')
  @PermitidoConPin()
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'reservas-costo-cancelar', topes: [[60, MINUTO]] })
  @ApiOkResponse({
    description: 'Lo que corresponde cobrar si se cancela en este momento',
    standardSchema: esquemaCostoCancelar,
  })
  @ApiConflictResponse({ description: 'Ya estaba cancelada', standardSchema: esquemaErrorApi })
  async costo(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('reservaId') reservaId: string,
  ): Promise<RespuestaCostoCancelar> {
    const { plazo, opciones } = valorDe(
      await this.cancelar.consultar(
        solicitante(sesion, acceso),
        idDeRuta(reservaId, noEncontrada),
        sesion.metodo === 'pin',
      ),
    );
    return {
      gratisHasta: typeof plazo === 'string' ? null : plazo,
      nuncaGratis: plazo === 'nunca',
      opciones: opciones.map(({ motivo, penalidad }) => ({
        motivo,
        penalidad: penalidad.aTexto(),
      })),
    };
  }

  @Post(':reservaId/cancelacion')
  @PermitidoConPin()
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({
    nombre: 'reservas-cancelar',
    topes: [
      [10, MINUTO],
      [60, HORA],
    ],
  })
  @ApiBody({ schema: cuerpoOpenApi(esquemaCancelar) })
  @ApiOkResponse({
    description: 'Como quedó. El mismo pedido repetido devuelve lo mismo. No se deshace',
    standardSchema: esquemaReserva,
  })
  @ApiBadRequestResponse({ description: 'Datos inválidos', standardSchema: esquemaErrorApi })
  @ApiConflictResponse({
    description: 'Ya estaba cancelada, cambió lo que se cobra o hoy no se puede',
    standardSchema: esquemaErrorApi,
  })
  async cancelarla(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('reservaId') reservaId: string,
    @Body(new CuerpoValidado(esquemaCancelar)) cuerpo: CuerpoCancelar,
  ): Promise<RespuestaReserva> {
    // Bajan lo que se debe, también de quien ya durmió ahí: quedan a nombre de alguien que escribió su contraseña.
    const conPin = sesion.metodo === 'pin';
    if (conPin && cuerpo.motivo !== 'huesped') throw requiereContrasena();
    const id = idDeRuta(reservaId, noEncontrada);
    return aRespuestaReserva(
      valorDe(
        await this.cancelar.ejecutar(
          solicitante(sesion, acceso),
          { ...cuerpo, reservaId: id },
          conPin,
        ),
      ),
      conPin,
    );
  }
}
