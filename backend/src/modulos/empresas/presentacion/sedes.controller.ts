import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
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
  Requiere,
  PermitidoASoporte,
} from '../../../compartido/presentacion/seguridad/autorizacion.decorador';
import {
  type SesionDePeticion,
  SesionActual,
} from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { GestionarSedes } from '../aplicacion/gestionar-sedes';
import type { EstadoSede } from '../dominio/sede';
import { excepcionDeSede, respuestaSede, sedeInexistente } from './errores-sedes';
import {
  type CuerpoCrearSede,
  type CuerpoEditarSede,
  esquemaCrearSede,
  esquemaEditarSede,
  esquemaSede,
  esquemaSedes,
  type RespuestaSede,
  type RespuestaSedes,
} from './esquemas-sedes';
import { idDeRuta, solicitante } from '../../../compartido/presentacion/seguridad/solicitud';

const idSede = (valor: string): string => idDeRuta(valor, sedeInexistente);
const error = (description: string) => ({ description, standardSchema: esquemaErrorApi });

/** Las sedes del hotel (#63). Solo el dueño: `sedes.gestionar` no está en ningún rol de sede. */
@ApiTags('sedes')
@ApiErroresComunes()
@Controller({ path: 'sedes', version: '1' })
export class SedesController {
  constructor(@Inject(GestionarSedes) private readonly gestionar: GestionarSedes) {}

  @Requiere('sedes.gestionar')
  @PermitidoASoporte()
  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ description: 'Todas las sedes, activas primero', standardSchema: esquemaSedes })
  async sedes(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
  ): Promise<RespuestaSedes> {
    const sedes = await this.gestionar.listar(solicitante(sesion, acceso));
    return { sedes: sedes.map(respuestaSede) };
  }

  @Requiere('sedes.gestionar')
  @Post()
  @ApiBody({ schema: cuerpoOpenApi(esquemaCrearSede) })
  @ApiCreatedResponse({
    description: 'Sede creada (o la misma, si se repite)',
    standardSchema: esquemaSede,
  })
  @ApiBadRequestResponse(error('Nombre, municipio o RNT inválidos'))
  @ApiConflictResponse(error('Nombre o RNT repetidos, tope alcanzado o id usado con otros datos'))
  async crear(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Body(new CuerpoValidado(esquemaCrearSede)) cuerpo: CuerpoCrearSede,
  ): Promise<RespuestaSede> {
    const r = await this.gestionar.crear(solicitante(sesion, acceso), {
      ...cuerpo,
      sedeId: cuerpo.sedeId.toLowerCase(),
    });
    if (!r.ok) throw excepcionDeSede(r.error);
    return respuestaSede(r.valor);
  }

  @Requiere('sedes.gestionar')
  @Patch(':sedeId')
  @ApiBody({ schema: cuerpoOpenApi(esquemaEditarSede) })
  @ApiOkResponse({ description: 'La sede como quedó', standardSchema: esquemaSede })
  @ApiBadRequestResponse(error('Nombre, municipio o RNT inválidos'))
  @ApiNotFoundResponse(error('No es una sede del hotel'))
  @ApiConflictResponse(error('Nombre o RNT repetidos'))
  async editar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('sedeId') sedeId: string,
    @Body(new CuerpoValidado(esquemaEditarSede)) cuerpo: CuerpoEditarSede,
  ): Promise<RespuestaSede> {
    const r = await this.gestionar.editar(solicitante(sesion, acceso), idSede(sedeId), cuerpo);
    if (!r.ok) throw excepcionDeSede(r.error);
    return respuestaSede(r.valor);
  }

  @Requiere('sedes.gestionar')
  @Post(':sedeId/desactivar')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({
    description: 'Inactiva: nadie entra a ella; sus datos y roles se conservan',
  })
  @ApiNotFoundResponse(error('No es una sede del hotel'))
  @ApiConflictResponse(error('Es la última sede activa'))
  async desactivar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('sedeId') sedeId: string,
  ): Promise<void> {
    await this.cambiarEstado(sesion, acceso, sedeId, 'inactiva');
  }

  @Requiere('sedes.gestionar')
  @Post(':sedeId/reactivar')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Activa de nuevo, con los roles que tenía' })
  @ApiNotFoundResponse(error('No es una sede del hotel'))
  async reactivar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('sedeId') sedeId: string,
  ): Promise<void> {
    await this.cambiarEstado(sesion, acceso, sedeId, 'activa');
  }

  private async cambiarEstado(
    sesion: SesionDePeticion,
    acceso: AccesoDePeticion,
    sedeId: string,
    estado: EstadoSede,
  ): Promise<void> {
    const r = await this.gestionar.cambiarEstado(
      solicitante(sesion, acceso),
      idSede(sedeId),
      estado,
    );
    if (!r.ok) throw excepcionDeSede(r.error);
  }
}
