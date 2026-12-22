import {
  Body,
  Controller,
  Delete,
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
import { idDeRuta, solicitante } from '../../../compartido/presentacion/seguridad/solicitud';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { GestionarTipos } from '../aplicacion/gestionar-tipos';
import type { DatosTipo, TipoHabitacion } from '../dominio/inventario';
import { inexistente, respuestaError, valorDe } from './errores-inventario-http';
import {
  type CuerpoCrearTipo,
  type CuerpoEditarTipo,
  esquemaCrearTipo,
  esquemaEditarTipo,
  esquemaTipo,
  type RespuestaTipo,
} from './esquemas-inventario';

const idTipo = (valor: string): string =>
  idDeRuta(valor, inexistente('tipo_habitacion.no_encontrado'));
const respuesta = (tipo: TipoHabitacion): RespuestaTipo => ({
  ...tipo,
  amenidades: [...tipo.amenidades],
});

/** Tipos de habitación de la sede activa (#65). El precio de cada uno es de #71. */
@ApiTags('habitaciones')
@ApiErroresComunes()
@Requiere('habitaciones.gestionar')
@Controller({ path: 'tipos-habitacion', version: '1' })
export class TiposHabitacionController {
  constructor(@Inject(GestionarTipos) private readonly tipos: GestionarTipos) {}

  @Post()
  @ApiBody({ schema: cuerpoOpenApi(esquemaCrearTipo) })
  @ApiCreatedResponse({
    description: 'Tipo creado (o el mismo, si se repite)',
    standardSchema: esquemaTipo,
  })
  @ApiBadRequestResponse(respuestaError('Nombre, capacidad, camas o amenidades inválidos'))
  @ApiConflictResponse(respuestaError('Nombre repetido, tope alcanzado o id con otros datos'))
  async crear(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Body(new CuerpoValidado(esquemaCrearTipo)) cuerpo: CuerpoCrearTipo,
  ): Promise<RespuestaTipo> {
    return respuesta(valorDe(await this.tipos.crear(solicitante(sesion, acceso), cuerpo)));
  }

  @Patch(':tipoId')
  @ApiBody({ schema: cuerpoOpenApi(esquemaEditarTipo) })
  @ApiOkResponse({ description: 'El tipo como quedó', standardSchema: esquemaTipo })
  @ApiBadRequestResponse(respuestaError('Nombre, capacidad, camas o amenidades inválidos'))
  @ApiNotFoundResponse(respuestaError('No es un tipo de la sede'))
  @ApiConflictResponse(respuestaError('Nombre repetido'))
  async editar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('tipoId') tipoId: string,
    @Body(new CuerpoValidado(esquemaEditarTipo)) cuerpo: CuerpoEditarTipo,
  ): Promise<RespuestaTipo> {
    const cambios = cuerpo as Partial<DatosTipo>;
    return respuesta(
      valorDe(await this.tipos.editar(solicitante(sesion, acceso), idTipo(tipoId), cambios)),
    );
  }

  @Delete(':tipoId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Eliminado' })
  @ApiNotFoundResponse(respuestaError('No es un tipo de la sede'))
  @ApiConflictResponse(respuestaError('Tiene habitaciones'))
  async eliminar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('tipoId') tipoId: string,
  ): Promise<void> {
    valorDe(await this.tipos.eliminar(solicitante(sesion, acceso), idTipo(tipoId)));
  }
}
