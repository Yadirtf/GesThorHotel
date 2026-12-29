import {
  Body,
  Controller,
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
import { CerrarEstadia } from '../aplicacion/cerrar-estadia';
import { ReabrirEstadia } from '../aplicacion/reabrir-estadia';
import { SalirAntes } from '../aplicacion/salir-antes';
import { errorFolio } from '../dominio/errores-folio';
import { valorDe } from './errores-folios-http';
import { aRespuestaFolio, esquemaFolio, type RespuestaFolio } from './esquemas-folios';
import {
  type CuerpoDeshacerSalida,
  type CuerpoSalida,
  type CuerpoSalirAntes,
  esquemaDeshacerSalida,
  esquemaSalida,
  esquemaSalirAntes,
} from './esquemas-salidas';

const noEncontrada = (): never =>
  valorDe({ ok: false, error: errorFolio('folio.reserva_no_encontrada') });

/** El check-out de una reserva (#102, ADR-0035). */
@ApiTags('folios')
@ApiErroresComunes()
@Requiere('folios.gestionar')
@ApiNotFoundResponse({
  description: 'No hay esa reserva en la sede',
  standardSchema: esquemaErrorApi,
})
@Controller({ path: 'reservas/:reservaId/salida', version: '1' })
export class SalidasController {
  constructor(
    @Inject(CerrarEstadia) private readonly cerrar: CerrarEstadia,
    @Inject(ReabrirEstadia) private readonly reabrir: ReabrirEstadia,
    @Inject(SalirAntes) private readonly antes: SalirAntes,
  ) {}

  /** Con PIN sí: no recibe dinero, solo comprueba que no falte. */
  @Put()
  @PermitidoConPin()
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({
    nombre: 'folios-salida',
    topes: [
      [30, MINUTO],
      [300, HORA],
    ],
  })
  @ApiBody({ schema: cuerpoOpenApi(esquemaSalida) })
  @ApiOkResponse({
    description: 'Como quedó la cuenta. Repetirlo no cambia nada',
    standardSchema: esquemaFolio,
  })
  @ApiBadRequestResponse({ description: 'Datos inválidos', standardSchema: esquemaErrorApi })
  @ApiConflictResponse({
    description:
      'Falta el check-in, no es el día, alguna cuenta no está en cero o ya se hizo el check-out',
    standardSchema: esquemaErrorApi,
  })
  async salio(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('reservaId') reservaId: string,
    @Body(new CuerpoValidado(esquemaSalida)) { salidaId }: CuerpoSalida,
  ): Promise<RespuestaFolio> {
    const folio = await this.cerrar.ejecutar(
      solicitante(sesion, acceso),
      { reservaId: idDeRuta(reservaId, noEncontrada), salidaId },
      sesion.metodo === 'pin',
    );
    return aRespuestaFolio(valorDe(folio));
  }

  /** Sin PIN: baja lo que se cobra. */
  @Put('anticipada')
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({
    nombre: 'folios-salir-antes',
    topes: [
      [20, MINUTO],
      [120, HORA],
    ],
  })
  @ApiBody({ schema: cuerpoOpenApi(esquemaSalirAntes) })
  @ApiOkResponse({
    description: 'La cuenta sin las noches que no duerme. Repetirlo no quita más',
    standardSchema: esquemaFolio,
  })
  @ApiBadRequestResponse({ description: 'Datos inválidos', standardSchema: esquemaErrorApi })
  @ApiConflictResponse({
    description:
      'Falta el check-in, ya salió, no hay noches por quitar, la cuenta cambió o la debe una empresa',
    standardSchema: esquemaErrorApi,
  })
  async seVaAntes(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('reservaId') reservaId: string,
    @Body(new CuerpoValidado(esquemaSalirAntes)) cuerpo: CuerpoSalirAntes,
  ): Promise<RespuestaFolio> {
    const folio = await this.antes.ejecutar(solicitante(sesion, acceso), {
      ...cuerpo,
      reservaId: idDeRuta(reservaId, noEncontrada),
    });
    return aRespuestaFolio(valorDe(folio));
  }

  /** Sin PIN: queda a nombre de alguien que escribió su contraseña. */
  @Post('deshacer')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({
    nombre: 'folios-deshacer-salida',
    topes: [
      [10, MINUTO],
      [60, HORA],
    ],
  })
  @ApiBody({ schema: cuerpoOpenApi(esquemaDeshacerSalida) })
  @ApiOkResponse({
    description: 'Como quedó la cuenta. Después de una hora lo hace un dueño o administrador',
    standardSchema: esquemaFolio,
  })
  @ApiBadRequestResponse({ description: 'Datos inválidos', standardSchema: esquemaErrorApi })
  @ApiConflictResponse({
    description: 'No se había ido, pasó el plazo u otra persona ya está en la habitación',
    standardSchema: esquemaErrorApi,
  })
  async noSalio(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('reservaId') reservaId: string,
    @Body(new CuerpoValidado(esquemaDeshacerSalida)) cuerpo: CuerpoDeshacerSalida,
  ): Promise<RespuestaFolio> {
    const folio = await this.reabrir.ejecutar(solicitante(sesion, acceso), {
      ...cuerpo,
      reservaId: idDeRuta(reservaId, noEncontrada),
    });
    return aRespuestaFolio(valorDe(folio));
  }
}
