import { Controller, Get, Header, Inject, Param, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import type { AccesoDePeticion } from '../../../compartido/dominio/acceso';
import { ApiErroresComunes } from '../../../compartido/presentacion/contrato/errores-comunes.decorador';
import { esquemaErrorApi } from '../../../compartido/presentacion/contrato/esquema-error-api';
import {
  AccesoActual,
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
import { idDeRuta, solicitante } from '../../../compartido/presentacion/seguridad/solicitud';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { ConsultarCaja } from '../aplicacion/consultar-caja';
import { cajaNoEncontrada, valorDeCaja } from './errores-caja-http';
import {
  aRespuestaTurno,
  aRespuestaTurnos,
  type ConsultaTurnos,
  esquemaConsultaTurnos,
  esquemaTurno,
  esquemaTurnos,
  type RespuestaTurno,
  type RespuestaTurnos,
} from './esquemas-caja';

/** Las cajas de la sede (#97): cada quien ve las suyas, y con `caja.supervisar` las de todos. */
@ApiTags('caja')
@ApiErroresComunes()
@Requiere('folios.gestionar')
@Controller({ path: 'caja/turnos', version: '1' })
export class TurnosCajaController {
  constructor(@Inject(ConsultarCaja) private readonly consultar: ConsultarCaja) {}

  @PermitidoASoporte()
  @Get()
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'caja-turnos', topes: [[60, MINUTO]] })
  @ApiQuery({ name: 'estado', enum: ['abiertas', 'cerradas'] })
  @ApiQuery({ name: 'cursor', type: String, required: false, description: 'El `siguiente` previo' })
  @ApiOkResponse({ description: 'Las que puede ver', standardSchema: esquemaTurnos })
  @ApiBadRequestResponse({ description: 'Filtros inválidos', standardSchema: esquemaErrorApi })
  async listar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Query(new CuerpoValidado(esquemaConsultaTurnos)) { estado, cursor }: ConsultaTurnos,
  ): Promise<RespuestaTurnos> {
    const pagina = await this.consultar.turnos(
      solicitante(sesion, acceso),
      { estado, despuesDe: cursor ?? null },
      acceso.permisos.includes('caja.supervisar'),
    );
    return aRespuestaTurnos(pagina);
  }

  @PermitidoASoporte()
  @Get(':turnoId')
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'caja-turno', topes: [[60, MINUTO]] })
  @ApiOkResponse({ description: 'Esa caja, con su cierre', standardSchema: esquemaTurno })
  @ApiNotFoundResponse({
    description: 'No está en la sede, o es de otra persona y no supervisa',
    standardSchema: esquemaErrorApi,
  })
  async uno(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('turnoId') turnoId: string,
  ): Promise<RespuestaTurno> {
    const turno = await this.consultar.turno(
      solicitante(sesion, acceso),
      idDeRuta(turnoId, cajaNoEncontrada),
      acceso.permisos.includes('caja.supervisar'),
    );
    return aRespuestaTurno(valorDeCaja(turno));
  }
}
