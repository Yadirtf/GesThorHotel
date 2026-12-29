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
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { CambiarCompania } from '../aplicacion/cambiar-compania';
import { ConsultarCompanias } from '../aplicacion/consultar-companias';
import { RegistrarCompania } from '../aplicacion/registrar-compania';
import type { DatosPedidos } from '../dominio/compania';
import { companiaInexistente, respuestaError, valorDe } from './errores-companias-http';
import {
  aCompania,
  aCompanias,
  type CuerpoBuscarCompanias,
  type CuerpoEditarCompania,
  type CuerpoRegistrarCompania,
  esquemaBuscarCompanias,
  esquemaCompania,
  esquemaCompanias,
  esquemaEditarCompania,
  esquemaRegistrarCompania,
  type RespuestaCompania,
  type RespuestaCompanias,
} from './esquemas-companias';

const idCompania = (valor: string): string => idDeRuta(valor, companiaInexistente);

/** Todo lo demás de una compañía lo maneja también el administrador (#101). */
const puedeFiar = ({ permisos }: AccesoDePeticion): boolean => permisos.includes('companias.fiar');

/** Cada cambio deja un hecho en la actividad. */
const CAMBIOS = {
  topes: [
    [60, MINUTO],
    [300, HORA],
  ],
} as const;

/** Empresas y agencias a las que factura el hotel (#92): las mismas en todas sus sedes. Nada se abre con PIN. */
@ApiTags('companias')
@ApiErroresComunes()
@Requiere('companias.gestionar')
@Controller({ path: 'companias', version: '1' })
export class CompaniasController {
  constructor(
    @Inject(ConsultarCompanias) private readonly consultar: ConsultarCompanias,
    @Inject(RegistrarCompania) private readonly registrar: RegistrarCompania,
    @Inject(CambiarCompania) private readonly cambiar: CambiarCompania,
  ) {}

  /** POST: un NIT puede ser de una persona y no debe quedar en la dirección, el historial ni los registros. */
  @Post('busquedas')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  // Se busca al escribir: alcanza para un turno largo.
  @LimitePorCuenta({
    nombre: 'companias-buscar',
    topes: [
      [60, MINUTO],
      [1500, 24 * HORA],
    ],
  })
  @ApiBody({ schema: cuerpoOpenApi(esquemaBuscarCompanias) })
  @ApiOkResponse({
    description: 'Por el comienzo del NIT o de palabras del nombre, hasta 50',
    standardSchema: esquemaCompanias,
  })
  async buscar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Body(new CuerpoValidado(esquemaBuscarCompanias)) cuerpo: CuerpoBuscarCompanias,
  ): Promise<RespuestaCompanias> {
    return aCompanias(await this.consultar.buscar(solicitante(sesion, acceso), cuerpo));
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({
    nombre: 'companias-crear',
    topes: [
      [30, MINUTO],
      [120, HORA],
    ],
  })
  @ApiBody({ schema: cuerpoOpenApi(esquemaRegistrarCompania) })
  @ApiCreatedResponse({
    description: 'La compañía registrada (o la misma, si se repite)',
    standardSchema: esquemaCompania,
  })
  @ApiBadRequestResponse(respuestaError('Datos inválidos'))
  @ApiConflictResponse(respuestaError('NIT ya registrado, tope alcanzado o id con otros datos'))
  async crear(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Body(new CuerpoValidado(esquemaRegistrarCompania)) cuerpo: CuerpoRegistrarCompania,
  ): Promise<RespuestaCompania> {
    const quien = solicitante(sesion, acceso);
    return aCompania(valorDe(await this.registrar.ejecutar(quien, cuerpo, puedeFiar(acceso))));
  }

  @Get(':companiaId')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ description: 'La compañía', standardSchema: esquemaCompania })
  @ApiNotFoundResponse(respuestaError('No existe en este hotel'))
  async una(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('companiaId') companiaId: string,
  ): Promise<RespuestaCompania> {
    const id = idCompania(companiaId);
    return aCompania(valorDe(await this.consultar.una(solicitante(sesion, acceso), id)));
  }

  @Patch(':companiaId')
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'companias-editar', ...CAMBIOS })
  @ApiBody({ schema: cuerpoOpenApi(esquemaEditarCompania) })
  @ApiOkResponse({ description: 'La compañía como quedó', standardSchema: esquemaCompania })
  @ApiBadRequestResponse(respuestaError('Datos inválidos'))
  @ApiNotFoundResponse(respuestaError('No existe en este hotel'))
  @ApiConflictResponse(respuestaError('Alguien la cambió antes, o está archivada'))
  async editar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('companiaId') companiaId: string,
    @Body(new CuerpoValidado(esquemaEditarCompania)) cuerpo: CuerpoEditarCompania,
  ): Promise<RespuestaCompania> {
    const cambios = cuerpo as Partial<DatosPedidos> & { version: number };
    const quien = solicitante(sesion, acceso);
    const id = idCompania(companiaId);
    return aCompania(valorDe(await this.cambiar.editar(quien, id, cambios, puedeFiar(acceso))));
  }

  @Post(':companiaId/archivar')
  @HttpCode(HttpStatus.NO_CONTENT)
  @LimitePorCuenta({ nombre: 'companias-archivar', ...CAMBIOS })
  @ApiNoContentResponse({ description: 'Ya no se ofrece (o ya estaba archivada)' })
  @ApiNotFoundResponse(respuestaError('No existe en este hotel'))
  async archivar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('companiaId') companiaId: string,
  ): Promise<void> {
    const quien = solicitante(sesion, acceso);
    valorDe(await this.cambiar.archivar(quien, idCompania(companiaId), true));
  }

  @Post(':companiaId/reactivar')
  @HttpCode(HttpStatus.NO_CONTENT)
  @LimitePorCuenta({ nombre: 'companias-archivar', ...CAMBIOS })
  @ApiNoContentResponse({ description: 'Se vuelve a ofrecer (o ya se ofrecía)' })
  @ApiNotFoundResponse(respuestaError('No existe en este hotel'))
  async reactivar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('companiaId') companiaId: string,
  ): Promise<void> {
    const quien = solicitante(sesion, acceso);
    valorDe(await this.cambiar.archivar(quien, idCompania(companiaId), false));
  }
}
