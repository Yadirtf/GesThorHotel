import { Body, Controller, HttpCode, HttpStatus, Inject, Param, Patch, Post } from '@nestjs/common';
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
import { GestionarPlanes } from '../aplicacion/gestionar-planes';
import type { AjustesPedidos } from '../dominio/plan';
import { planInexistente, respuestaError, valorDe } from './errores-tarifas-http';
import {
  aPlan,
  type CuerpoAjustarPlan,
  type CuerpoCrearPlan,
  esquemaAjustarPlan,
  esquemaCrearPlan,
  esquemaPlan,
  type RespuestaPlan,
} from './esquemas-planes';

const idPlan = (valor: string): string => idDeRuta(valor, planInexistente);

/** Planes de precio de la sede activa (#79): suplemento por persona, descuento o los dos. */
@ApiTags('tarifas')
@ApiErroresComunes()
@Requiere('tarifas.gestionar')
@Controller({ path: 'planes', version: '1' })
export class PlanesController {
  constructor(@Inject(GestionarPlanes) private readonly planes: GestionarPlanes) {}

  @Post()
  // Archivar deja la fila: sin tope, crear y archivar sin parar llenaría la tabla.
  @LimitePorCuenta({
    nombre: 'planes-crear',
    topes: [
      [20, MINUTO],
      [60, HORA],
    ],
  })
  @ApiBody({ schema: cuerpoOpenApi(esquemaCrearPlan) })
  @ApiCreatedResponse({
    description: 'Plan creado (o el mismo, si se repite)',
    standardSchema: esquemaPlan,
  })
  @ApiBadRequestResponse(respuestaError('Nombre, suplemento o descuento inválidos'))
  @ApiConflictResponse(respuestaError('Nombre en uso, tope alcanzado o id con otros datos'))
  async crear(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Body(new CuerpoValidado(esquemaCrearPlan)) cuerpo: CuerpoCrearPlan,
  ): Promise<RespuestaPlan> {
    return aPlan(valorDe(await this.planes.crear(solicitante(sesion, acceso), cuerpo)));
  }

  @Patch(':planId')
  // Cada ajuste deja un hecho en la actividad.
  @LimitePorCuenta({
    nombre: 'planes-ajustar',
    topes: [
      [60, MINUTO],
      [300, HORA],
    ],
  })
  @ApiBody({ schema: cuerpoOpenApi(esquemaAjustarPlan) })
  @ApiOkResponse({
    description: 'El plan como quedó. Lo ya reservado no cambia',
    standardSchema: esquemaPlan,
  })
  @ApiBadRequestResponse(respuestaError('Suplemento o descuento inválidos'))
  @ApiNotFoundResponse(respuestaError('No es un plan activo de la sede'))
  async ajustar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('planId') planId: string,
    @Body(new CuerpoValidado(esquemaAjustarPlan)) cuerpo: CuerpoAjustarPlan,
  ): Promise<RespuestaPlan> {
    const cambios = cuerpo as Partial<AjustesPedidos>;
    return aPlan(
      valorDe(await this.planes.ajustar(solicitante(sesion, acceso), idPlan(planId), cambios)),
    );
  }

  @Post(':planId/archivar')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Ya no se ofrece (o ya estaba archivado). No se deshace' })
  @ApiNotFoundResponse(respuestaError('No es un plan de la sede'))
  async archivar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('planId') planId: string,
  ): Promise<void> {
    valorDe(await this.planes.archivar(solicitante(sesion, acceso), idPlan(planId)));
  }
}
