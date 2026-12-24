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
import { ApartarHabitaciones } from '../aplicacion/apartar-habitaciones';
import { CambiarApartadas } from '../aplicacion/cambiar-apartadas';
import { ConsultarGrupos } from '../aplicacion/consultar-grupos';
import { errorReserva } from '../dominio/errores-reserva';
import { valorDe } from './errores-reservas-http';
import {
  type CuerpoApartar,
  type CuerpoCambiarPlazo,
  esquemaApartar,
  esquemaCambiarPlazo,
} from './esquemas-bloqueos';
import { aRespuestaGrupo, esquemaGrupo, type RespuestaGrupo } from './esquemas-grupos';

const idBloqueo = (id: string): string =>
  idDeRuta(id, () => valorDe({ ok: false, error: errorReserva('bloqueo.no_encontrado') }));

const NO_EXISTE = {
  description: 'No hay ese grupo o esas habitaciones apartadas',
  standardSchema: esquemaErrorApi,
};
const INVALIDOS = { description: 'Datos inválidos', standardSchema: esquemaErrorApi };

/** Apartar habitaciones para un grupo sin venderlas (#93, ADR-0027). Quita inventario a la venta: pide la contraseña. */
@ApiTags('grupos')
@ApiErroresComunes()
@Requiere('reservas.gestionar')
@Controller({ path: 'bloqueos', version: '1' })
export class BloqueosController {
  constructor(
    @Inject(ApartarHabitaciones) private readonly apartarlas: ApartarHabitaciones,
    @Inject(CambiarApartadas) private readonly cambios: CambiarApartadas,
    @Inject(ConsultarGrupos) private readonly grupos: ConsultarGrupos,
  ) {}

  @Post()
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({
    nombre: 'bloqueos-apartar',
    topes: [
      [10, MINUTO],
      [30, HORA],
    ],
  })
  @ApiBody({ schema: cuerpoOpenApi(esquemaApartar) })
  @ApiCreatedResponse({
    description: 'El grupo. El mismo pedido repetido no aparta más',
    standardSchema: esquemaGrupo,
  })
  @ApiBadRequestResponse(INVALIDOS)
  @ApiNotFoundResponse(NO_EXISTE)
  @ApiConflictResponse({
    description: 'No alcanzan, no cumple la estancia mínima, se llegó al tope o el id ya se usó',
    standardSchema: esquemaErrorApi,
  })
  async apartar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Body(new CuerpoValidado(esquemaApartar)) cuerpo: CuerpoApartar,
  ): Promise<RespuestaGrupo> {
    const quien = solicitante(sesion, acceso);
    const { responsableId, companiaId = null, ...pedido } = cuerpo;
    // Sin decir quién responde es para un grupo que ya existe.
    const nuevo = responsableId !== undefined || companiaId !== null;
    const responsable = nuevo ? { responsableId: responsableId ?? null, companiaId } : undefined;
    valorDe(await this.apartarlas.ejecutar(quien, { ...pedido, responsable }));
    return this.leer(sesion, acceso, cuerpo.grupoId);
  }

  @Put(':bloqueoId/plazo')
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'bloqueos-plazo', topes: [[30, MINUTO]] })
  @ApiBody({ schema: cuerpoOpenApi(esquemaCambiarPlazo) })
  @ApiOkResponse({ description: 'El grupo con la nueva fecha', standardSchema: esquemaGrupo })
  @ApiBadRequestResponse(INVALIDOS)
  @ApiNotFoundResponse(NO_EXISTE)
  @ApiConflictResponse({
    description: 'Ya volvieron a la venta o alguien cambió la fecha',
    standardSchema: esquemaErrorApi,
  })
  async cambiarPlazo(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('bloqueoId') id: string,
    @Body(new CuerpoValidado(esquemaCambiarPlazo)) cuerpo: CuerpoCambiarPlazo,
  ): Promise<RespuestaGrupo> {
    const quien = solicitante(sesion, acceso);
    const grupoId = valorDe(await this.cambios.cambiarPlazo(quien, idBloqueo(id), cuerpo));
    return this.leer(sesion, acceso, grupoId);
  }

  @Post(':bloqueoId/liberacion')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'bloqueos-liberar', topes: [[30, MINUTO]] })
  @ApiOkResponse({
    description: 'El grupo sin ellas. Repetirlo no cambia nada',
    standardSchema: esquemaGrupo,
  })
  @ApiNotFoundResponse(NO_EXISTE)
  async liberar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('bloqueoId') id: string,
  ): Promise<RespuestaGrupo> {
    const grupoId = valorDe(await this.cambios.liberar(solicitante(sesion, acceso), idBloqueo(id)));
    return this.leer(sesion, acceso, grupoId);
  }

  private async leer(
    sesion: SesionDePeticion,
    acceso: AccesoDePeticion,
    grupoId: string,
  ): Promise<RespuestaGrupo> {
    return aRespuestaGrupo(
      valorDe(await this.grupos.uno(solicitante(sesion, acceso), grupoId, false)),
      false,
    );
  }
}
