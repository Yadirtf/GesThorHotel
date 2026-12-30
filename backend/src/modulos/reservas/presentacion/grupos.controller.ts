import { Body, Controller, Get, Header, Inject, Param, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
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
  PermitidoASoporte,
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
import { ConsultarGrupos } from '../aplicacion/consultar-grupos';
import { VenderGrupo } from '../aplicacion/vender-grupo';
import { errorReserva } from '../dominio/errores-reserva';
import { valorDe } from './errores-reservas-http';
import {
  aRespuestaGrupo,
  aRespuestaGrupos,
  type CuerpoAgregarAlGrupo,
  type CuerpoCrearGrupo,
  esquemaAgregarAlGrupo,
  esquemaCrearGrupo,
  esquemaGrupo,
  esquemaGrupos,
  type RespuestaGrupo,
  type RespuestaGrupos,
} from './esquemas-grupos';

const idGrupo = (id: string): string =>
  idDeRuta(id, () => valorDe({ ok: false, error: errorReserva('grupo.no_encontrado') }));

/** Los dos caminos venden hasta 20 habitaciones: comparten el tope. */
const VENDER = {
  nombre: 'grupos-vender',
  topes: [
    [10, MINUTO],
    [30, HORA],
  ],
} as const;
const NO_SE_VENDIO = {
  description: 'No alcanzan, cambió el precio, no cumple la estancia mínima o el id ya se usó',
  standardSchema: esquemaErrorApi,
};

/** Varias reservas con un responsable (#93, ADR-0027). Vender muchas a la vez pide la contraseña. */
@ApiTags('grupos')
@ApiErroresComunes()
@Requiere('reservas.gestionar')
@Controller({ path: 'grupos', version: '1' })
export class GruposController {
  constructor(
    @Inject(VenderGrupo) private readonly vender: VenderGrupo,
    @Inject(ConsultarGrupos) private readonly consultar: ConsultarGrupos,
  ) {}

  @Post()
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta(VENDER)
  @ApiBody({ schema: cuerpoOpenApi(esquemaCrearGrupo) })
  @ApiCreatedResponse({
    description: 'Todas o ninguna. El mismo pedido repetido devuelve el mismo grupo',
    standardSchema: esquemaGrupo,
  })
  @ApiBadRequestResponse({ description: 'Datos inválidos', standardSchema: esquemaErrorApi })
  @ApiConflictResponse(NO_SE_VENDIO)
  async crear(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Body(new CuerpoValidado(esquemaCrearGrupo)) cuerpo: CuerpoCrearGrupo,
  ): Promise<RespuestaGrupo> {
    valorDe(await this.vender.crear(solicitante(sesion, acceso), cuerpo));
    return this.leer(sesion, acceso, cuerpo.grupoId);
  }

  @Post(':grupoId/reservas')
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta(VENDER)
  @ApiBody({ schema: cuerpoOpenApi(esquemaAgregarAlGrupo) })
  @ApiCreatedResponse({
    description: 'El grupo con las nuevas, al precio de hoy; las que ya tenía no cambian',
    standardSchema: esquemaGrupo,
  })
  @ApiBadRequestResponse({ description: 'Datos inválidos', standardSchema: esquemaErrorApi })
  @ApiNotFoundResponse({ description: 'No hay ese grupo', standardSchema: esquemaErrorApi })
  @ApiConflictResponse(NO_SE_VENDIO)
  async agregar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('grupoId') id: string,
    @Body(new CuerpoValidado(esquemaAgregarAlGrupo)) cuerpo: CuerpoAgregarAlGrupo,
  ): Promise<RespuestaGrupo> {
    const grupoId = idGrupo(id);
    valorDe(await this.vender.agregar(solicitante(sesion, acceso), { ...cuerpo, grupoId }));
    return this.leer(sesion, acceso, grupoId);
  }

  @PermitidoASoporte()
  @Get()
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'grupos-listar', topes: [[60, MINUTO]] })
  @ApiOkResponse({ description: 'Hasta 50 que no han terminado', standardSchema: esquemaGrupos })
  async vigentes(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
  ): Promise<RespuestaGrupos> {
    return aRespuestaGrupos(await this.consultar.vigentes(solicitante(sesion, acceso)));
  }

  @PermitidoASoporte()
  @Get(':grupoId')
  @PermitidoConPin()
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'grupos-uno', topes: [[60, MINUTO]] })
  @ApiOkResponse({
    description: 'Con PIN, solo si no ha terminado y sin lo cancelado',
    standardSchema: esquemaGrupo,
  })
  @ApiNotFoundResponse({ description: 'No hay ese grupo', standardSchema: esquemaErrorApi })
  uno(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('grupoId') id: string,
  ): Promise<RespuestaGrupo> {
    return this.leer(sesion, acceso, idGrupo(id));
  }

  private async leer(
    sesion: SesionDePeticion,
    acceso: AccesoDePeticion,
    grupoId: string,
  ): Promise<RespuestaGrupo> {
    const conPin = sesion.metodo === 'pin';
    const leido = await this.consultar.uno(solicitante(sesion, acceso), grupoId, conPin);
    return aRespuestaGrupo(valorDe(leido), conPin);
  }
}
