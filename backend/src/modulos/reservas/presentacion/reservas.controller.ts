import {
  Body,
  Controller,
  Get,
  Header,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import type { AccesoDePeticion } from '../../../compartido/dominio/acceso';
import { cuerpoOpenApi } from '../../../compartido/presentacion/contrato/cuerpo-openapi';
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
import { idDeRuta, solicitante } from '../../../compartido/presentacion/seguridad/solicitud';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { ConsultarReservas } from '../aplicacion/consultar-reservas';
import { CrearReserva } from '../aplicacion/crear-reserva';
import { errorReserva } from '../dominio/errores-reserva';
import { escribirCursor, leerCursor } from './cursor';
import { valorDe } from './errores-reservas-http';
import {
  aRespuestaReserva,
  type ConsultaPaginaReservas,
  type CuerpoCrearReserva,
  esquemaCrearReserva,
  esquemaPaginaReservas,
  esquemaReserva,
  esquemaReservas,
  type RespuestaReserva,
  type RespuestaReservas,
} from './esquemas-reservas';
import { TOPE_DE_VENTAS } from './tope-de-ventas';

/** Las reservas de la sede activa (#80). El precio lo calcula el servidor y la habitación se asigna sola. */
@ApiTags('reservas')
@ApiErroresComunes()
@Requiere('reservas.gestionar')
@Controller({ path: 'reservas', version: '1' })
export class ReservasController {
  constructor(
    @Inject(CrearReserva) private readonly crearReserva: CrearReserva,
    @Inject(ConsultarReservas) private readonly consultar: ConsultarReservas,
  ) {}

  @Post()
  @PermitidoConPin()
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta(TOPE_DE_VENTAS)
  @ApiBody({ schema: cuerpoOpenApi(esquemaCrearReserva) })
  @ApiCreatedResponse({
    description: 'Como quedó. El mismo pedido repetido devuelve la misma reserva',
    standardSchema: esquemaReserva,
  })
  @ApiBadRequestResponse({ description: 'Datos inválidos', standardSchema: esquemaErrorApi })
  @ApiConflictResponse({
    description:
      'No quedan, cambió el precio, falta uno, no cumple la estancia mínima, la empresa no está activa, el huésped no autoriza sus datos o el id es de otra reserva',
    standardSchema: esquemaErrorApi,
  })
  async crear(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Body(new CuerpoValidado(esquemaCrearReserva)) cuerpo: CuerpoCrearReserva,
  ): Promise<RespuestaReserva> {
    const conPin = sesion.metodo === 'pin';
    if (conPin && cuerpo.companiaId !== null) throw requiereContrasena();
    return aRespuestaReserva(
      valorDe(await this.crearReserva.ejecutar(solicitante(sesion, acceso), cuerpo, conPin)),
      conPin,
    );
  }

  @PermitidoASoporte()
  @Get()
  @PermitidoConPin()
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'reservas-listar', topes: [[60, MINUTO]] })
  @ApiQuery({ name: 'cursor', type: String, required: false, description: 'De la página anterior' })
  @ApiOkResponse({
    description: 'De la última creada a la primera, 20 por página. Con PIN, solo las 20 últimas',
    standardSchema: esquemaReservas,
  })
  @ApiBadRequestResponse({ description: 'Cursor inválido', standardSchema: esquemaErrorApi })
  async ultimas(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Query(new CuerpoValidado(esquemaPaginaReservas)) { cursor }: ConsultaPaginaReservas,
  ): Promise<RespuestaReservas> {
    const conPin = sesion.metodo === 'pin';
    // Con PIN se comprueba lo recién vendido; recorrer el historial de huéspedes pide la contraseña.
    if (conPin && cursor !== undefined) throw requiereContrasena();
    const antesDe = cursor === undefined ? null : leerCursor(cursor);
    if (cursor !== undefined && antesDe === null) {
      throw new ExcepcionPublica(HttpStatus.BAD_REQUEST, 'Recarga la página', {
        codigo: 'reserva.cursor_invalido',
      });
    }
    const { reservas, siguiente } = await this.consultar.ejecutar(
      solicitante(sesion, acceso),
      antesDe,
    );
    return {
      reservas: reservas.map((r) => aRespuestaReserva(r, conPin)),
      siguiente: conPin || siguiente === null ? null : escribirCursor(siguiente),
    };
  }

  @PermitidoASoporte()
  @Get(':reservaId')
  @PermitidoConPin()
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'reservas-una', topes: [[120, MINUTO]] })
  @ApiOkResponse({
    description: 'La de ese id. Con PIN, solo si sigue en pie y no ha terminado',
    standardSchema: esquemaReserva,
  })
  @ApiNotFoundResponse({
    description: 'No hay esa reserva en la sede',
    standardSchema: esquemaErrorApi,
  })
  async una(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('reservaId') reservaId: string,
  ): Promise<RespuestaReserva> {
    const conPin = sesion.metodo === 'pin';
    const encontrada = await this.consultar.porId(
      solicitante(sesion, acceso),
      idDeRuta(reservaId, () =>
        valorDe({ ok: false, error: errorReserva('reserva.no_encontrada') }),
      ),
      conPin,
    );
    return aRespuestaReserva(valorDe(encontrada), conPin);
  }
}
