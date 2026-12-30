import {
  Body,
  Controller,
  Delete,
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
  PermitidoASoporte,
} from '../../../compartido/presentacion/seguridad/autorizacion.decorador';
import {
  type SesionDePeticion,
  SesionActual,
} from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import { idDeRuta, solicitante } from '../../../compartido/presentacion/seguridad/solicitud';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { ConsultarInventario } from '../aplicacion/consultar-inventario';
import { GestionarHabitaciones } from '../aplicacion/gestionar-habitaciones';
import type { DatosHabitacion } from '../dominio/inventario';
import { CAMPOS_DEL_LOTE, inexistente, respuestaError, valorDe } from './errores-inventario-http';
import {
  type CuerpoAgregarHabitaciones,
  type CuerpoEditarHabitacion,
  esquemaAgregadas,
  esquemaAgregarHabitaciones,
  esquemaEditarHabitacion,
  esquemaHabitacion,
  esquemaInventario,
  type RespuestaAgregadas,
  type RespuestaHabitacion,
  type RespuestaInventario,
} from './esquemas-inventario';

const idHabitacion = (valor: string): string =>
  idDeRuta(valor, inexistente('habitacion.no_encontrada'));

/** Las habitaciones de la sede activa (#65). Las gestionan el dueño y el administrador de esa sede. */
@ApiTags('habitaciones')
@ApiErroresComunes()
@Requiere('habitaciones.gestionar')
@Controller({ path: 'habitaciones', version: '1' })
export class HabitacionesController {
  constructor(
    @Inject(ConsultarInventario) private readonly consultar: ConsultarInventario,
    @Inject(GestionarHabitaciones) private readonly habitaciones: GestionarHabitaciones,
  ) {}

  @PermitidoASoporte()
  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({
    description: 'Pisos, tipos y habitaciones de la sede, en orden',
    standardSchema: esquemaInventario,
  })
  async inventario(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
  ): Promise<RespuestaInventario> {
    const { pisos, tipos, habitaciones } = await this.consultar.ejecutar(
      solicitante(sesion, acceso),
    );
    return {
      pisos: [...pisos],
      tipos: tipos.map((t) => ({ ...t, amenidades: [...t.amenidades] })),
      habitaciones: [...habitaciones],
    };
  }

  @Post()
  @ApiBody({ schema: cuerpoOpenApi(esquemaAgregarHabitaciones) })
  @ApiCreatedResponse({
    description: 'Todas creadas, con su piso si es nuevo (o las mismas, si se repite)',
    standardSchema: esquemaAgregadas,
  })
  @ApiBadRequestResponse(respuestaError('Número, tipo, piso o cantidad inválidos'))
  @ApiConflictResponse(respuestaError('Números repetidos, tope alcanzado o ids con otros datos'))
  async agregar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Body(new CuerpoValidado(esquemaAgregarHabitaciones)) cuerpo: CuerpoAgregarHabitaciones,
  ): Promise<RespuestaAgregadas> {
    const creadas = valorDe(
      await this.habitaciones.agregar(solicitante(sesion, acceso), cuerpo),
      CAMPOS_DEL_LOTE,
    );
    return { habitaciones: [...creadas] };
  }

  @Patch(':habitacionId')
  @ApiBody({ schema: cuerpoOpenApi(esquemaEditarHabitacion) })
  @ApiOkResponse({ description: 'La habitación como quedó', standardSchema: esquemaHabitacion })
  @ApiBadRequestResponse(respuestaError('Número, tipo o piso inválidos'))
  @ApiNotFoundResponse(respuestaError('No es una habitación de la sede'))
  @ApiConflictResponse(respuestaError('Número repetido, o apartada para un grupo y con otro tipo'))
  async editar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('habitacionId') habitacionId: string,
    @Body(new CuerpoValidado(esquemaEditarHabitacion)) cuerpo: CuerpoEditarHabitacion,
  ): Promise<RespuestaHabitacion> {
    const cambios = cuerpo as Partial<DatosHabitacion>;
    return valorDe(
      await this.habitaciones.editar(
        solicitante(sesion, acceso),
        idHabitacion(habitacionId),
        cambios,
      ),
    );
  }

  @Post(':habitacionId/desactivar')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Fuera del inventario: ni se vende ni se cobra' })
  @ApiNotFoundResponse(respuestaError('No es una habitación de la sede'))
  @ApiConflictResponse(respuestaError('Tiene noches vendidas desde hoy'))
  async desactivar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('habitacionId') habitacionId: string,
  ): Promise<void> {
    const id = idHabitacion(habitacionId);
    valorDe(await this.habitaciones.cambiarEstado(solicitante(sesion, acceso), id, 'inactiva'));
  }

  @Post(':habitacionId/reactivar')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'De vuelta en el inventario' })
  @ApiNotFoundResponse(respuestaError('No es una habitación de la sede'))
  async reactivar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('habitacionId') habitacionId: string,
  ): Promise<void> {
    const id = idHabitacion(habitacionId);
    valorDe(await this.habitaciones.cambiarEstado(solicitante(sesion, acceso), id, 'activa'));
  }

  @Delete(':habitacionId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Eliminada' })
  @ApiNotFoundResponse(respuestaError('No es una habitación de la sede'))
  @ApiConflictResponse(respuestaError('Tiene historia: se desactiva'))
  async eliminar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('habitacionId') habitacionId: string,
  ): Promise<void> {
    valorDe(
      await this.habitaciones.eliminar(solicitante(sesion, acceso), idHabitacion(habitacionId)),
    );
  }
}
