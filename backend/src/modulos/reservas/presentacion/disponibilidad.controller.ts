import { Controller, Get, Header, Inject, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { AccesoDePeticion } from '../../../compartido/dominio/acceso';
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
  LimitePorCuenta,
  MINUTO,
} from '../../../compartido/presentacion/seguridad/limite-por-cuenta';
import { requiereContrasena } from '../../../compartido/presentacion/seguridad/requiere-contrasena';
import { SinContarUso } from '../../../compartido/presentacion/seguridad/sin-contar-uso.decorador';
import { solicitante } from '../../../compartido/presentacion/seguridad/solicitud';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { ConsultarDisponibilidad } from '../aplicacion/consultar-disponibilidad';
import { valorDe } from './errores-reservas-http';
import {
  type ConsultaCotizar,
  esquemaCotizar,
  esquemaDisponibilidad,
  type RespuestaDisponibilidad,
} from './esquemas-disponibilidad';

/** Qué se puede vender en la sede activa y a cuánto (#73, #80). Orienta: quien asegura la habitación es la reserva. */
@ApiTags('disponibilidad')
@ApiErroresComunes()
@Requiere('reservas.gestionar')
@Controller({ path: 'disponibilidad', version: '1' })
export class DisponibilidadController {
  constructor(
    @Inject(ConsultarDisponibilidad) private readonly consultar: ConsultarDisponibilidad,
  ) {}

  @PermitidoASoporte()
  @Get()
  @PermitidoConPin()
  // Con una cotización abierta la app la repite cada minuto.
  @SinContarUso()
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'disponibilidad', topes: [[60, MINUTO]] })
  @ApiQuery({
    name: 'entrada',
    type: String,
    required: false,
    description: 'Primera noche, AAAA-MM-DD',
  })
  @ApiQuery({
    name: 'salida',
    type: String,
    required: false,
    description: 'Día de salida: esa noche no se ocupa. Sin fechas, esta noche',
  })
  @ApiQuery({ name: 'personas', type: Number, description: 'Cuántas se hospedan, de 1 a 20' })
  @ApiQuery({
    name: 'companiaId',
    type: String,
    required: false,
    description: 'Por cuál empresa viene: ofrece también su tarifa de convenio. No con PIN',
  })
  @ApiOkResponse({
    description:
      'Cada tipo con cuántas quedan libres todas esas noches y su precio. Uno lleno viene con 0; uno sin habitaciones activas no viene',
    standardSchema: esquemaDisponibilidad,
  })
  @ApiBadRequestResponse({
    description: 'Fechas inválidas, pasadas o muy lejanas',
    standardSchema: esquemaErrorApi,
  })
  async disponibilidad(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Query(new CuerpoValidado(esquemaCotizar)) consulta: ConsultaCotizar,
  ): Promise<RespuestaDisponibilidad> {
    const { entrada, salida, personas, companiaId = null } = consulta;
    if (companiaId !== null && sesion.metodo === 'pin') throw requiereContrasena();
    const fechas = entrada !== undefined && salida !== undefined ? { entrada, salida } : null;
    const { tipos, planes, otrasFechas, ...resto } = valorDe(
      await this.consultar.ejecutar(solicitante(sesion, acceso), { fechas, personas, companiaId }),
    );
    return {
      ...resto,
      tipos: tipos.map(({ total, tramos, planes: totales, ...tipo }) => ({
        ...tipo,
        total: total?.aTexto() ?? null,
        tramos: tramos.map((t) => ({ ...t, precio: t.precio.aTexto() })),
        planes: totales.map((p) => ({ ...p, total: p.total.aTexto() })),
      })),
      planes: planes.map(({ suplemento, ...plan }) => ({
        ...plan,
        suplemento: suplemento?.aTexto() ?? null,
      })),
      otrasFechas: otrasFechas.map((n) => ({ ...n })),
    };
  }
}
