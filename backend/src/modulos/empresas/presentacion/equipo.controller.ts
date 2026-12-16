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
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import type { AccesoDePeticion } from '../../../compartido/dominio/acceso';
import { cuerpoOpenApi } from '../../../compartido/presentacion/contrato/cuerpo-openapi';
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
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import type { Solicitante } from '../aplicacion/actor-equipo';
import { CambiarEquipo } from '../aplicacion/cambiar-equipo';
import { ConsultarEquipo } from '../aplicacion/consultar-equipo';
import { excepcionDeEquipo, miembroInexistente } from './errores-equipo';
import {
  type CuerpoCambiarDueno,
  type CuerpoCambiarRoles,
  esquemaCambiarDueno,
  esquemaCambiarRoles,
  esquemaEquipo,
  esquemaRoles,
  type RespuestaEquipo,
  type RespuestaRoles,
} from './esquemas-equipo';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const solicitante = (sesion: SesionDePeticion, acceso: AccesoDePeticion): Solicitante => ({
  cuentaId: sesion.cuentaId,
  empresaId: sesion.empresaId,
  acceso,
});
const idMiembro = (valor: string): string => {
  if (!UUID.test(valor)) throw miembroInexistente();
  return valor.toLowerCase();
};
const error = (description: string) => ({ description, standardSchema: esquemaErrorApi });

/** El equipo del hotel y sus roles por sede (#61, ADR-0013). Las reglas viven en PoliticaEquipo. */
@ApiTags('equipo')
@ApiErroresComunes()
@Controller({ path: 'equipo', version: '1' })
export class EquipoController {
  constructor(
    @Inject(ConsultarEquipo) private readonly consultar: ConsultarEquipo,
    @Inject(CambiarEquipo) private readonly cambiar: CambiarEquipo,
  ) {}

  @Requiere('equipo.ver')
  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ description: 'El equipo que ve quien pide', standardSchema: esquemaEquipo })
  async equipo(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
  ): Promise<RespuestaEquipo> {
    const miembros = await this.consultar.ejecutar(solicitante(sesion, acceso));
    return { miembros: miembros.map((m) => ({ ...m, roles: [...m.roles] })) };
  }

  @Requiere('equipo.gestionar')
  @Put(':miembroId/roles')
  @ApiBody({ schema: cuerpoOpenApi(esquemaCambiarRoles) })
  @ApiOkResponse({ description: 'Roles que quedaron', standardSchema: esquemaRoles })
  @ApiBadRequestResponse(error('Datos inválidos o sede que no es del hotel'))
  @ApiNotFoundResponse(error('No está en el equipo'))
  async cambiarRoles(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('miembroId') miembroId: string,
    @Body(new CuerpoValidado(esquemaCambiarRoles)) cuerpo: CuerpoCambiarRoles,
  ): Promise<RespuestaRoles> {
    const r = await this.cambiar.cambiarRoles(
      solicitante(sesion, acceso),
      idMiembro(miembroId),
      cuerpo.roles.map((x) => ({ sedeId: x.sedeId.toLowerCase(), rol: x.rol })),
    );
    if (!r.ok) throw excepcionDeEquipo(r.error);
    return { roles: [...r.valor] };
  }

  @Requiere('equipo.gestionar')
  @Post(':miembroId/desactivar')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNotFoundResponse(error('No está en el equipo'))
  @ApiUnprocessableEntityResponse(error('Es el último dueño activo'))
  async desactivar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('miembroId') miembroId: string,
  ): Promise<void> {
    const r = await this.cambiar.cambiarEstado(
      solicitante(sesion, acceso),
      idMiembro(miembroId),
      'inactivo',
    );
    if (!r.ok) throw excepcionDeEquipo(r.error);
  }

  @Requiere('equipo.gestionar')
  @Post(':miembroId/reactivar')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNotFoundResponse(error('No está en el equipo'))
  async reactivar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('miembroId') miembroId: string,
  ): Promise<void> {
    const r = await this.cambiar.cambiarEstado(
      solicitante(sesion, acceso),
      idMiembro(miembroId),
      'activo',
    );
    if (!r.ok) throw excepcionDeEquipo(r.error);
  }

  @Requiere('equipo.gestionar')
  @Put(':miembroId/dueno')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBody({ schema: cuerpoOpenApi(esquemaCambiarDueno) })
  @ApiNotFoundResponse(error('No está en el equipo'))
  @ApiUnprocessableEntityResponse(error('Es el último dueño activo'))
  async cambiarDueno(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('miembroId') miembroId: string,
    @Body(new CuerpoValidado(esquemaCambiarDueno)) cuerpo: CuerpoCambiarDueno,
  ): Promise<void> {
    const r = await this.cambiar.cambiarDueno(
      solicitante(sesion, acceso),
      idMiembro(miembroId),
      cuerpo.esDueno,
    );
    if (!r.ok) throw excepcionDeEquipo(r.error);
  }
}
