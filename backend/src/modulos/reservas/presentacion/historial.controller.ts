import { Controller, Get, Header, Inject, Param } from '@nestjs/common';
import { ApiConflictResponse, ApiNotFoundResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { AccesoDePeticion } from '../../../compartido/dominio/acceso';
import { ApiErroresComunes } from '../../../compartido/presentacion/contrato/errores-comunes.decorador';
import { esquemaErrorApi } from '../../../compartido/presentacion/contrato/esquema-error-api';
import {
  AccesoActual,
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
import { HistorialDeHuesped } from '../aplicacion/historial-de-huesped';
import { errorReserva } from '../dominio/errores-reserva';
import { valorDe } from './errores-reservas-http';
import {
  aRespuestaHistorial,
  esquemaHistorial,
  type RespuestaHistorial,
} from './esquema-historial';

const noEncontrado = (): never =>
  valorDe({ ok: false, error: errorReserva('reserva.huesped_no_encontrado') });

/** Las reservas de un huésped, para su ficha (#84). Como la ficha, pide la contraseña: con PIN no se abre. */
@ApiTags('reservas')
@ApiErroresComunes()
@Requiere('reservas.gestionar')
@Controller({ path: 'reservas/de-huesped', version: '1' })
export class HistorialController {
  constructor(@Inject(HistorialDeHuesped) private readonly historial: HistorialDeHuesped) {}

  @Get(':huespedId')
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({
    nombre: 'reservas-de-huesped',
    topes: [
      [60, MINUTO],
      [300, HORA],
    ],
  })
  @ApiOkResponse({
    description:
      'De la entrada más reciente a la más antigua, hasta 20, en las sedes donde lleva reservas',
    standardSchema: esquemaHistorial,
  })
  @ApiNotFoundResponse({
    description: 'No existe en esta empresa',
    standardSchema: esquemaErrorApi,
  })
  @ApiConflictResponse({
    description: 'Retiró la autorización de sus datos',
    standardSchema: esquemaErrorApi,
  })
  async ver(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('huespedId') huespedId: string,
  ): Promise<RespuestaHistorial> {
    const id = idDeRuta(huespedId, noEncontrado);
    return aRespuestaHistorial(
      valorDe(await this.historial.ejecutar(solicitante(sesion, acceso), id)),
    );
  }
}
