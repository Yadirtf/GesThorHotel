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
  Put,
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
import { DeshacerLlegada } from '../aplicacion/deshacer-llegada';
import { PrepararLlegada } from '../aplicacion/preparar-llegada';
import { RegistrarLlegada } from '../aplicacion/registrar-llegada';
import { errorReserva } from '../dominio/errores-reserva';
import { valorDe } from './errores-reservas-http';
import {
  aRespuestaPreparacion,
  type CuerpoDeshacerLlegada,
  type CuerpoRegistrarLlegada,
  esquemaDeshacerLlegada,
  esquemaPreparacionLlegada,
  esquemaRegistrarLlegada,
  type RespuestaPreparacionLlegada,
} from './esquemas-llegadas';
import { aRespuestaReserva, esquemaReserva, type RespuestaReserva } from './esquemas-reservas';

const noEncontrada = (): never =>
  valorDe({ ok: false, error: errorReserva('reserva.no_encontrada') });

/** El check-in de una reserva (#98). */
@ApiTags('reservas')
@ApiErroresComunes()
@Requiere('reservas.gestionar')
@ApiNotFoundResponse({
  description: 'No hay esa reserva en la sede',
  standardSchema: esquemaErrorApi,
})
@Controller({ path: 'reservas', version: '1' })
export class LlegadasController {
  constructor(
    @Inject(PrepararLlegada) private readonly preparar: PrepararLlegada,
    @Inject(RegistrarLlegada) private readonly registrar: RegistrarLlegada,
    @Inject(DeshacerLlegada) private readonly deshacer: DeshacerLlegada,
  ) {}

  @Get(':reservaId/llegada')
  @PermitidoConPin()
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'reservas-ver-llegada', topes: [[60, MINUTO]] })
  @ApiOkResponse({
    description: 'Lo que hace falta para el check-in. Con PIN, solo si sigue en pie',
    standardSchema: esquemaPreparacionLlegada,
  })
  async ver(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('reservaId') reservaId: string,
  ): Promise<RespuestaPreparacionLlegada> {
    const conPin = sesion.metodo === 'pin';
    const id = idDeRuta(reservaId, noEncontrada);
    const lista = await this.preparar.ejecutar(solicitante(sesion, acceso), id, conPin);
    return aRespuestaPreparacion(valorDe(lista), conPin);
  }

  @Put(':reservaId/llegada')
  @PermitidoConPin()
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({
    nombre: 'reservas-registrar-llegada',
    topes: [
      [30, MINUTO],
      [300, HORA],
    ],
  })
  @ApiBody({ schema: cuerpoOpenApi(esquemaRegistrarLlegada) })
  @ApiOkResponse({
    description: 'Como quedó. Repetirlo no cambia nada',
    standardSchema: esquemaReserva,
  })
  @ApiBadRequestResponse({ description: 'Datos inválidos', standardSchema: esquemaErrorApi })
  @ApiConflictResponse({
    description: 'Hoy no le toca, la habitación no está lista, ya llegó o alguien la cambió',
    standardSchema: esquemaErrorApi,
  })
  async llego(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('reservaId') reservaId: string,
    @Body(new CuerpoValidado(esquemaRegistrarLlegada)) cuerpo: CuerpoRegistrarLlegada,
  ): Promise<RespuestaReserva> {
    const conPin = sesion.metodo === 'pin';
    const pedido = { ...cuerpo, reservaId: idDeRuta(reservaId, noEncontrada) };
    return aRespuestaReserva(
      valorDe(await this.registrar.ejecutar(solicitante(sesion, acceso), pedido, conPin)),
      conPin,
    );
  }

  /** Sin PIN: queda a nombre de alguien que escribió su contraseña. */
  @Post(':reservaId/llegada/deshacer')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({
    nombre: 'reservas-deshacer-llegada',
    topes: [
      [10, MINUTO],
      [60, HORA],
    ],
  })
  @ApiBody({ schema: cuerpoOpenApi(esquemaDeshacerLlegada) })
  @ApiOkResponse({
    description: 'Como quedó. Después de una hora lo hace un dueño o administrador',
    standardSchema: esquemaReserva,
  })
  @ApiBadRequestResponse({ description: 'Datos inválidos', standardSchema: esquemaErrorApi })
  @ApiConflictResponse({
    description: 'No había llegado, ya terminó o pasó el plazo',
    standardSchema: esquemaErrorApi,
  })
  async noLlego(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('reservaId') reservaId: string,
    @Body(new CuerpoValidado(esquemaDeshacerLlegada)) cuerpo: CuerpoDeshacerLlegada,
  ): Promise<RespuestaReserva> {
    const pedido = { ...cuerpo, reservaId: idDeRuta(reservaId, noEncontrada) };
    return aRespuestaReserva(
      valorDe(await this.deshacer.ejecutar(solicitante(sesion, acceso), pedido)),
      false,
    );
  }
}
