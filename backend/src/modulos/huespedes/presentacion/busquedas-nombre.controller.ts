import { Body, Controller, Header, HttpCode, HttpStatus, Inject, Post } from '@nestjs/common';
import { ApiBadRequestResponse, ApiBody, ApiOkResponse, ApiTags } from '@nestjs/swagger';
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
import { solicitante } from '../../../compartido/presentacion/seguridad/solicitud';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { BuscarPorNombre } from '../aplicacion/buscar-por-nombre';
import { respuestaError, valorDe } from './errores-huespedes-http';
import {
  aEncontrado,
  type CuerpoBuscarNombre,
  esquemaBuscarNombre,
  esquemaEncontrados,
  type RespuestaEncontrados,
} from './esquemas-huespedes';

/**
 * Buscar huéspedes por nombre (#84). Aparte de la búsqueda por número exacto: esta sirve para recorrer la lista, así
 * que con PIN no se puede y tiene su propio tope.
 */
@ApiTags('huespedes')
@ApiErroresComunes()
@Requiere('huespedes.gestionar')
@Controller({ path: 'huespedes/busquedas-por-nombre', version: '1' })
export class BusquedasNombreController {
  constructor(@Inject(BuscarPorNombre) private readonly buscar: BuscarPorNombre) {}

  /** POST: el nombre no puede quedar en la dirección, el historial ni los registros. */
  @Post()
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  // Se busca al escribir: alcanza para un turno largo, no para copiar la lista del hotel.
  @LimitePorCuenta({
    nombre: 'huespedes-buscar-nombre',
    topes: [
      [60, MINUTO],
      [300, HORA],
      [1500, 24 * HORA],
    ],
  })
  @ApiBody({ schema: cuerpoOpenApi(esquemaBuscarNombre) })
  @ApiOkResponse({
    description: 'Los que tienen nombres o apellidos que empiezan así, hasta 10',
    standardSchema: esquemaEncontrados,
  })
  @ApiBadRequestResponse(respuestaError('Muy corto, o no es un nombre'))
  async porNombre(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Body(new CuerpoValidado(esquemaBuscarNombre)) { nombre }: CuerpoBuscarNombre,
  ): Promise<RespuestaEncontrados> {
    const { huespedes, hayMas } = valorDe(
      await this.buscar.ejecutar(solicitante(sesion, acceso), nombre),
    );
    return { huespedes: huespedes.map(aEncontrado), hayMas };
  }
}
