import {
  Body,
  Controller,
  Get,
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
} from '../../../compartido/presentacion/seguridad/limite-por-cuenta';
import { idDeRuta, solicitante } from '../../../compartido/presentacion/seguridad/solicitud';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { CambiarAutorizacion } from '../aplicacion/cambiar-autorizacion';
import { FichaHuesped } from '../aplicacion/ficha-huesped';
import { GestionarContacto } from '../aplicacion/gestionar-contacto';
import { RevelarDocumento } from '../aplicacion/revelar-documento';
import { huespedInexistente, respuestaError, valorDe } from './errores-huespedes-http';
import {
  aAutorizacion,
  type CuerpoContacto,
  type CuerpoDecidir,
  esquemaAutorizacion,
  esquemaContacto,
  esquemaDecidir,
  esquemaDocumento,
  type RespuestaAutorizacion,
  type RespuestaDocumento,
} from './esquemas-huespedes';
import { aHuesped, esquemaHuesped, type RespuestaHuesped } from './esquemas-ficha';

/** Lo que exige la Ley 1581: el texto que se lee, el contacto del hotel, la decisión del huésped y ver su número. */
@ApiTags('huespedes')
@ApiErroresComunes()
@Requiere('huespedes.gestionar')
@Controller({ version: '1' })
export class DatosPersonalesController {
  constructor(
    @Inject(GestionarContacto) private readonly contacto: GestionarContacto,
    @Inject(CambiarAutorizacion) private readonly autorizaciones: CambiarAutorizacion,
    @Inject(FichaHuesped) private readonly fichas: FichaHuesped,
    @Inject(RevelarDocumento) private readonly documentos: RevelarDocumento,
  ) {}

  @Get('autorizacion-datos')
  @PermitidoConPin()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({
    description: 'El texto que se le lee hoy al huésped, con los datos del hotel',
    standardSchema: esquemaAutorizacion,
  })
  async vigente(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
  ): Promise<RespuestaAutorizacion> {
    return aAutorizacion(await this.contacto.consultar(solicitante(sesion, acceso)));
  }

  @Put('autorizacion-datos/contacto')
  @Header('Cache-Control', 'no-store')
  @Requiere('huespedes.configurar')
  @ApiBody({ schema: cuerpoOpenApi(esquemaContacto) })
  @ApiOkResponse({
    description: 'El texto con el contacto puesto',
    standardSchema: esquemaAutorizacion,
  })
  @ApiBadRequestResponse(respuestaError('Correo o teléfono inválidos'))
  @ApiConflictResponse(respuestaError('Otra persona lo cambió a la vez'))
  async definirContacto(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Body(new CuerpoValidado(esquemaContacto)) cuerpo: CuerpoContacto,
  ): Promise<RespuestaAutorizacion> {
    return aAutorizacion(valorDe(await this.contacto.definir(solicitante(sesion, acceso), cuerpo)));
  }

  @Post('huespedes/:huespedId/autorizaciones')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiBody({ schema: cuerpoOpenApi(esquemaDecidir) })
  @ApiOkResponse({
    description: 'La ficha con la decisión del huésped',
    standardSchema: esquemaHuesped,
  })
  @ApiBadRequestResponse(respuestaError('Datos inválidos'))
  @ApiNotFoundResponse(respuestaError('No existe en esta empresa'))
  @ApiConflictResponse(respuestaError('El texto leído ya no es el vigente'))
  async decidir(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('huespedId') huespedId: string,
    @Body(new CuerpoValidado(esquemaDecidir)) cuerpo: CuerpoDecidir,
  ): Promise<RespuestaHuesped> {
    const id = idDeRuta(huespedId, huespedInexistente);
    const quien = solicitante(sesion, acceso);
    const vista = valorDe(await this.autorizaciones.ejecutar(quien, id, cuerpo));
    return aHuesped(await this.fichas.completar(quien, vista));
  }

  /** POST: verlo deja constancia de quién lo vio. */
  @Post('huespedes/:huespedId/documento/revelar')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({ nombre: 'huespedes-revelar', topes: [[60, HORA]] })
  @ApiOkResponse({ description: 'El número completo', standardSchema: esquemaDocumento })
  @ApiNotFoundResponse(respuestaError('No existe en esta empresa o no tiene documento'))
  @ApiConflictResponse(respuestaError('Retiró su autorización'))
  @ApiServiceUnavailableResponse(respuestaError('No se puede leer ahora'))
  async revelar(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Param('huespedId') huespedId: string,
  ): Promise<RespuestaDocumento> {
    const id = idDeRuta(huespedId, huespedInexistente);
    return valorDe(await this.documentos.ejecutar(solicitante(sesion, acceso), id));
  }
}
