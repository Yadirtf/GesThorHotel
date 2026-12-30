import type { Resultado } from '@gesthor/dominio';
import { Body, Controller, Get, Header, HttpStatus, Inject, Put } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiOkResponse,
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
import { solicitante } from '../../../compartido/presentacion/seguridad/solicitud';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { GestionarPoliticas } from '../aplicacion/gestionar-politicas';
import type { ErrorPoliticas, PoliticaVigente } from '../dominio/politica-sede';
import {
  type CuerpoDefinirPoliticas,
  esquemaDefinirPoliticas,
  esquemaPoliticas,
  type RespuestaPoliticas,
} from './esquemas-politicas';

/** Las condiciones de la sede activa (#70): recepción las consulta; dueño y administrador las definen. */
@ApiTags('politicas')
@ApiErroresComunes()
@Controller({ path: 'politicas', version: '1' })
export class PoliticasController {
  constructor(@Inject(GestionarPoliticas) private readonly politicas: GestionarPoliticas) {}

  @PermitidoASoporte()
  @Get()
  @PermitidoConPin()
  @Requiere('reservas.gestionar')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({
    description: 'Las vigentes. Con versión 0, las de por defecto: nadie ha guardado ninguna',
    standardSchema: esquemaPoliticas,
  })
  async vigentes(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
  ): Promise<RespuestaPoliticas> {
    return aRespuesta(await this.politicas.vigente(solicitante(sesion, acceso)));
  }

  @Put()
  @Requiere('politicas.gestionar')
  @ApiBody({ schema: cuerpoOpenApi(esquemaDefinirPoliticas) })
  @ApiOkResponse({
    description: 'Como quedaron. Valen para las reservas nuevas',
    standardSchema: esquemaPoliticas,
  })
  @ApiBadRequestResponse({ description: 'Datos inválidos', standardSchema: esquemaErrorApi })
  @ApiConflictResponse({
    description: 'Alguien más las cambió después de esa versión',
    standardSchema: esquemaErrorApi,
  })
  async definir(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Body(new CuerpoValidado(esquemaDefinirPoliticas))
    { version, ...pedida }: CuerpoDefinirPoliticas,
  ): Promise<RespuestaPoliticas> {
    return aRespuesta(
      valorDe(await this.politicas.definir(solicitante(sesion, acceso), version, pedida)),
    );
  }
}

const aRespuesta = ({ numero, ...politica }: PoliticaVigente): RespuestaPoliticas => ({
  ...politica,
  version: numero,
});

function valorDe(resultado: Resultado<PoliticaVigente, ErrorPoliticas>): PoliticaVigente {
  if (resultado.ok) return resultado.valor;
  const { codigo, mensaje } = resultado.error;
  if (codigo === 'politicas.version_vieja') {
    throw new ExcepcionPublica(HttpStatus.CONFLICT, mensaje, { codigo });
  }
  throw new ExcepcionPublica(HttpStatus.BAD_REQUEST, mensaje, {
    codigo,
    campos: { horaSalida: mensaje },
  });
}
