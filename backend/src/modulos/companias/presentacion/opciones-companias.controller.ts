import { Body, Controller, Header, HttpCode, HttpStatus, Inject, Post } from '@nestjs/common';
import { ApiBody, ApiOkResponse, ApiTags } from '@nestjs/swagger';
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
import { OfrecerCompanias } from '../aplicacion/ofrecer-companias';
import {
  aOpciones,
  type CuerpoOpciones,
  esquemaBuscarOpciones,
  esquemaOpciones,
  type RespuestaOpciones,
} from './esquemas-opciones';

/** Elegir una compañía sin poder gestionarlas (#92): recepción solo ve el nombre y el NIT de las activas. */
@ApiTags('companias')
@ApiErroresComunes()
@Requiere('companias.ver')
@Controller({ path: 'companias/opciones', version: '1' })
export class OpcionesCompaniasController {
  constructor(@Inject(OfrecerCompanias) private readonly ofrecer: OfrecerCompanias) {}

  /** POST, como las búsquedas: un NIT puede ser de una persona. */
  @Post()
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @LimitePorCuenta({
    nombre: 'companias-opciones',
    topes: [
      [60, MINUTO],
      [1500, 24 * HORA],
    ],
  })
  @ApiBody({ schema: cuerpoOpenApi(esquemaBuscarOpciones) })
  @ApiOkResponse({
    description: 'Activas, por el comienzo del NIT o de palabras del nombre, hasta 10',
    standardSchema: esquemaOpciones,
  })
  async opciones(
    @SesionActual() sesion: SesionDePeticion,
    @AccesoActual() acceso: AccesoDePeticion,
    @Body(new CuerpoValidado(esquemaBuscarOpciones)) { texto }: CuerpoOpciones,
  ): Promise<RespuestaOpciones> {
    return aOpciones(await this.ofrecer.ejecutar(solicitante(sesion, acceso), texto));
  }
}
