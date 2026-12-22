import { Controller, Get, Header, Inject, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { AccesoDePeticion } from '../../../compartido/dominio/acceso';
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
import { solicitante } from '../../../compartido/presentacion/seguridad/solicitud';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { ConsultarDisponibilidad } from '../aplicacion/consultar-disponibilidad';
import { valorDe } from './errores-disponibilidad-http';
import {
  type ConsultaNoches,
  esquemaDisponibilidad,
  esquemaNoches,
  type RespuestaDisponibilidad,
} from './esquemas-disponibilidad';

/** Qué se puede vender en la sede activa (#73). Orienta: quien asegura la habitación es la reserva. */
@ApiTags('disponibilidad')
@ApiErroresComunes()
@Requiere('reservas.gestionar')
@Controller({ path: 'disponibilidad', version: '1' })
export class DisponibilidadController {
  constructor(
    @Inject(ConsultarDisponibilidad) private readonly consultar: ConsultarDisponibilidad,
  ) {}

  @Get()
  @PermitidoConPin()
  @Header('Cache-Control', 'no-store')
  @ApiQuery({ name: 'entrada', type: String, description: 'Primera noche, AAAA-MM-DD' })
  @ApiQuery({ name: 'salida', type: String, description: 'Día de salida: esa noche no se ocupa' })
  @ApiOkResponse({
    description:
      'Habitaciones libres todas esas noches, por tipo. Un tipo lleno viene con 0; uno sin habitaciones activas no viene',
    standardSchema: esquemaDisponibilidad,
  })
  @ApiBadRequestResponse({
    description: 'Fechas inválidas, pasadas o muy lejanas',
    standardSchema: esquemaErrorApi,
  })
  async disponibilidad(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Query(new CuerpoValidado(esquemaNoches)) noches: ConsultaNoches,
  ): Promise<RespuestaDisponibilidad> {
    const tipos = valorDe(await this.consultar.ejecutar(solicitante(sesion, acceso), noches));
    return { tipos: tipos.map((t) => ({ ...t })) };
  }
}
