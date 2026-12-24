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
  ApiServiceUnavailableResponse,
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
import { ConsultarHoja } from '../aplicacion/consultar-hoja';
import { FirmarLlegada } from '../aplicacion/firmar-llegada';
import { VerFirma } from '../aplicacion/ver-firma';
import { errorReserva } from '../dominio/errores-reserva';
import { valorDe } from './errores-reservas-http';
import {
  aEstadoHoja,
  aFirmaVista,
  type CuerpoFirmar,
  type CuerpoVerFirma,
  esquemaEstadoHoja,
  esquemaFirmada,
  esquemaFirmar,
  esquemaFirmaVista,
  esquemaVerFirma,
  type RespuestaEstadoHoja,
  type RespuestaFirmada,
  type RespuestaFirmaVista,
} from './esquemas-firmas';

const noEncontrada = (): never =>
  valorDe({ ok: false, error: errorReserva('reserva.no_encontrada') });
const NO_DISPONIBLE = {
  description: 'Ahora no se pueden guardar ni ver firmas',
  standardSchema: esquemaErrorApi,
};

/** La hoja que firma quien llega (#98, ADR-0032). Opcional: el check-in no la espera. */
@ApiTags('reservas')
@ApiErroresComunes()
@Requiere('reservas.gestionar')
@ApiNotFoundResponse({
  description: 'No hay esa reserva o esa firma en la sede',
  standardSchema: esquemaErrorApi,
})
@Controller({ path: 'reservas', version: '1' })
export class FirmasLlegadaController {
  constructor(
    @Inject(ConsultarHoja) private readonly consultar: ConsultarHoja,
    @Inject(FirmarLlegada) private readonly firmar: FirmarLlegada,
    @Inject(VerFirma) private readonly verFirma: VerFirma,
  ) {}

  @Get(':reservaId/llegada/hoja')
  @PermitidoConPin()
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'reservas-ver-hoja', topes: [[60, MINUTO]] })
  @ApiOkResponse({
    description: 'La hoja para firmar, o cuándo se firmó. Con PIN, solo si la reserva sigue en pie',
    standardSchema: esquemaEstadoHoja,
  })
  @ApiConflictResponse({ description: 'No ha llegado', standardSchema: esquemaErrorApi })
  async hoja(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('reservaId') reservaId: string,
  ): Promise<RespuestaEstadoHoja> {
    const id = idDeRuta(reservaId, noEncontrada);
    const conPin = sesion.metodo === 'pin';
    return aEstadoHoja(
      valorDe(await this.consultar.ejecutar(solicitante(sesion, acceso), id, conPin)),
    );
  }

  @Put(':reservaId/llegada/firma')
  @PermitidoConPin()
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({
    nombre: 'reservas-firmar',
    topes: [
      [20, MINUTO],
      [200, HORA],
    ],
  })
  @ApiBody({ schema: cuerpoOpenApi(esquemaFirmar) })
  @ApiOkResponse({
    description: 'Quedó firmada. Repetirlo no cambia nada',
    standardSchema: esquemaFirmada,
  })
  @ApiBadRequestResponse({ description: 'Firma inválida', standardSchema: esquemaErrorApi })
  @ApiConflictResponse({
    description: 'Falta su permiso, la hoja cambió o ya estaba firmada',
    standardSchema: esquemaErrorApi,
  })
  @ApiServiceUnavailableResponse(NO_DISPONIBLE)
  async firma(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('reservaId') reservaId: string,
    @Body(new CuerpoValidado(esquemaFirmar)) cuerpo: CuerpoFirmar,
  ): Promise<RespuestaFirmada> {
    const pedido = { ...cuerpo, reservaId: idDeRuta(reservaId, noEncontrada) };
    const conPin = sesion.metodo === 'pin';
    const en = valorDe(await this.firmar.ejecutar(solicitante(sesion, acceso), pedido, conPin));
    return { en: en.toISOString() };
  }

  /** POST: verla deja constancia de quién la vio. Sin PIN, como el documento. */
  @Post(':reservaId/llegada/firma/ver')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({
    nombre: 'reservas-ver-firma',
    topes: [
      [30, HORA],
      [100, 24 * HORA],
    ],
  })
  @ApiBody({ schema: cuerpoOpenApi(esquemaVerFirma) })
  @ApiOkResponse({
    description: 'La hoja como se mostró ese día, con su firma',
    standardSchema: esquemaFirmaVista,
  })
  @ApiBadRequestResponse({ description: 'Datos inválidos', standardSchema: esquemaErrorApi })
  @ApiConflictResponse({
    description: 'El huésped retiró su autorización, o la que dio después no nombra la firma',
    standardSchema: esquemaErrorApi,
  })
  @ApiServiceUnavailableResponse(NO_DISPONIBLE)
  async ver(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('reservaId') reservaId: string,
    @Body(new CuerpoValidado(esquemaVerFirma)) cuerpo: CuerpoVerFirma,
  ): Promise<RespuestaFirmaVista> {
    const pedido = { ...cuerpo, reservaId: idDeRuta(reservaId, noEncontrada) };
    return aFirmaVista(valorDe(await this.verFirma.ejecutar(solicitante(sesion, acceso), pedido)));
  }
}
