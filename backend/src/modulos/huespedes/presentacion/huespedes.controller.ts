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
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { AccesoDePeticion } from '../../../compartido/dominio/acceso';
import { cuerpoOpenApi } from '../../../compartido/presentacion/contrato/cuerpo-openapi';
import { ApiErroresComunes } from '../../../compartido/presentacion/contrato/errores-comunes.decorador';
import {
  AccesoActual,
  PermitidoConPin,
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
import { BuscarHuespedes } from '../aplicacion/buscar-huespedes';
import { EditarHuesped } from '../aplicacion/editar-huesped';
import { FichaHuesped } from '../aplicacion/ficha-huesped';
import { RegistrarHuesped } from '../aplicacion/registrar-huesped';
import { huespedInexistente, respuestaError, valorDe } from './errores-huespedes-http';
import {
  aEncontrado,
  type CuerpoBuscar,
  type CuerpoEditar,
  type CuerpoRegistrar,
  esquemaBuscar,
  esquemaEditar,
  esquemaEncontrados,
  esquemaRegistrar,
  type RespuestaEncontrados,
} from './esquemas-huespedes';
import { aHuesped, esquemaHuesped, type RespuestaHuesped } from './esquemas-ficha';

const traeDocumento = (cuerpo: unknown): boolean =>
  typeof cuerpo === 'object' && cuerpo !== null && 'documento' in cuerpo;

/** Los huéspedes de la empresa, en todas sus sedes (#72). El documento completo nunca sale por estas rutas. */
@ApiTags('huespedes')
@ApiErroresComunes()
@Requiere('huespedes.gestionar')
@Controller({ path: 'huespedes', version: '1' })
export class HuespedesController {
  constructor(
    @Inject(BuscarHuespedes) private readonly buscar: BuscarHuespedes,
    @Inject(RegistrarHuesped) private readonly registrar: RegistrarHuesped,
    @Inject(EditarHuesped) private readonly editar: EditarHuesped,
    @Inject(FichaHuesped) private readonly fichas: FichaHuesped,
  ) {}

  /** POST: el número de documento no puede quedar en la dirección, el historial ni los registros. */
  @Post('busquedas')
  @PermitidoConPin()
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({
    nombre: 'huespedes-buscar',
    topes: [
      [30, MINUTO],
      [300, HORA],
    ],
  })
  @ApiBody({ schema: cuerpoOpenApi(esquemaBuscar) })
  @ApiOkResponse({
    description: 'Los que tienen ese documento o ese celular exactos, hasta 10',
    standardSchema: esquemaEncontrados,
  })
  @ApiBadRequestResponse(respuestaError('No es un documento ni un celular'))
  @ApiServiceUnavailableResponse(respuestaError('No se pueden buscar documentos ahora'))
  async encontrar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Body(new CuerpoValidado(esquemaBuscar)) { texto }: CuerpoBuscar,
  ): Promise<RespuestaEncontrados> {
    const { huespedes, hayMas } = valorDe(
      await this.buscar.ejecutar(solicitante(sesion, acceso), texto),
    );
    return { huespedes: huespedes.map(aEncontrado), hayMas };
  }

  @Post()
  @PermitidoConPin()
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({
    nombre: 'huespedes-crear',
    topes: [
      [30, MINUTO],
      [120, HORA],
    ],
  })
  @ApiBody({ schema: cuerpoOpenApi(esquemaRegistrar) })
  @ApiCreatedResponse({ description: 'La ficha creada', standardSchema: esquemaHuesped })
  @ApiBadRequestResponse(respuestaError('Datos inválidos'))
  @ApiConflictResponse(
    respuestaError('Documento ya registrado, o el texto leído ya no es el vigente'),
  )
  @ApiServiceUnavailableResponse(respuestaError('El registro de huéspedes no está disponible'))
  async crear(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Body(new CuerpoValidado(esquemaRegistrar)) cuerpo: CuerpoRegistrar,
  ): Promise<RespuestaHuesped> {
    const quien = solicitante(sesion, acceso);
    const vista = valorDe(await this.registrar.ejecutar(quien, cuerpo));
    // Repetir un registro devuelve la ficha guardada, y con PIN no se ve por cuál empresa viene.
    if (sesion.metodo === 'pin') return aHuesped({ ...vista, compania: null });
    return aHuesped(await this.fichas.completar(quien, vista));
  }

  @Get(':huespedId')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({
    description: 'La ficha, con el documento oculto',
    standardSchema: esquemaHuesped,
  })
  @ApiNotFoundResponse(respuestaError('No existe en esta empresa'))
  async ficha(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('huespedId') huespedId: string,
  ): Promise<RespuestaHuesped> {
    const id = idDeRuta(huespedId, huespedInexistente);
    const quien = solicitante(sesion, acceso);
    const vista = valorDe(await this.buscar.consultar(quien, id));
    return aHuesped(await this.fichas.completar(quien, vista));
  }

  /** Con documento tiene tope: la respuesta dice si ese número ya está en el hotel. */
  @Patch(':huespedId')
  @LimitePorCuenta({ nombre: 'huespedes-corregir', topes: [[60, HORA]], si: traeDocumento })
  @Header('Cache-Control', 'no-store')
  @ApiBody({ schema: cuerpoOpenApi(esquemaEditar) })
  @ApiOkResponse({ description: 'La ficha corregida', standardSchema: esquemaHuesped })
  @ApiBadRequestResponse(respuestaError('Datos inválidos'))
  @ApiNotFoundResponse(respuestaError('No existe en esta empresa'))
  @ApiConflictResponse(
    respuestaError('Otra persona la cambió, está bloqueada o el documento es de otra ficha'),
  )
  @ApiServiceUnavailableResponse(respuestaError('No se pueden guardar documentos ahora'))
  async corregir(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('huespedId') huespedId: string,
    @Body(new CuerpoValidado(esquemaEditar)) cuerpo: CuerpoEditar,
  ): Promise<RespuestaHuesped> {
    const id = idDeRuta(huespedId, huespedInexistente);
    const quien = solicitante(sesion, acceso);
    const vista = valorDe(await this.editar.ejecutar(quien, id, cuerpo));
    return aHuesped(await this.fichas.completar(quien, vista));
  }
}
