import { Body, Controller, HttpCode, HttpStatus, Inject, Post } from '@nestjs/common';
import { ApiBadRequestResponse, ApiBody, ApiNoContentResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { cuerpoOpenApi } from '../../../compartido/presentacion/contrato/cuerpo-openapi';
import { ApiErroresComunes } from '../../../compartido/presentacion/contrato/errores-comunes.decorador';
import { esquemaErrorApi } from '../../../compartido/presentacion/contrato/esquema-error-api';
import { Publica } from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { ContarPaso } from '../aplicacion/contar-paso';
import { type CuerpoPaso, esquemaPaso } from './esquemas-conversion';

/** Cuenta hasta dónde llega quien arma su plan (#83). No recibe ni guarda quién es. */
@ApiTags('conversion')
@ApiErroresComunes()
@Controller({ path: 'conversion/pasos', version: '1' })
export class PasosController {
  constructor(@Inject(ContarPaso) private readonly contar: ContarPaso) {}

  @Post()
  @Publica()
  @HttpCode(HttpStatus.NO_CONTENT)
  // Una visita da a lo sumo cinco pasos; varias personas pueden compartir la red del hotel.
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiBody({ schema: cuerpoOpenApi(esquemaPaso) })
  @ApiNoContentResponse({
    description: 'Recibido. No confirma que se contó: con mucha carga se descarta',
  })
  @ApiBadRequestResponse({ description: 'El paso no existe', standardSchema: esquemaErrorApi })
  async recibir(@Body(new CuerpoValidado(esquemaPaso)) { paso }: CuerpoPaso): Promise<void> {
    await this.contar.ejecutar(paso);
  }
}
