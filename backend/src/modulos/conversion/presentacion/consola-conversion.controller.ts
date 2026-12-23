import { Controller, Get, Header, HttpStatus, Inject, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ApiErroresComunes } from '../../../compartido/presentacion/contrato/errores-comunes.decorador';
import { esquemaErrorApi } from '../../../compartido/presentacion/contrato/esquema-error-api';
import { ExcepcionPublica } from '../../../compartido/presentacion/filtros/excepcion-publica';
import {
  type SesionDePeticion,
  SesionActual,
} from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import { SoloOperador } from '../../../compartido/presentacion/seguridad/operador.decorador';
import { CuerpoValidado } from '../../../compartido/presentacion/validacion/cuerpo-validado';
import { CONTEO_PASOS, type ConteoPasos } from '../aplicacion/puertos/conteo-pasos';
import { PERIODOS } from '../dominio/pasos';
import {
  type ConsultaPeriodo,
  esquemaConversion,
  esquemaPeriodo,
  type RespuestaConversion,
} from './esquemas-conversion';

/** En qué paso se van los hoteles que arman su plan (#83), para quien administra la plataforma. */
@ApiTags('consola')
@ApiErroresComunes()
@SoloOperador()
@Controller({ path: 'consola/conversion', version: '1' })
export class ConsolaConversionController {
  constructor(@Inject(CONTEO_PASOS) private readonly conteo: ConteoPasos) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiQuery({ name: 'dias', enum: [...PERIODOS], description: 'Cuántos días, contando hoy' })
  @ApiOkResponse({
    description: 'Cuántas veces se llegó a cada paso',
    standardSchema: esquemaConversion,
  })
  @ApiBadRequestResponse({ description: 'Ese periodo no existe', standardSchema: esquemaErrorApi })
  async ver(
    @SesionActual() sesion: SesionDePeticion,
    @Query(new CuerpoValidado(esquemaPeriodo)) { dias }: ConsultaPeriodo,
  ): Promise<RespuestaConversion> {
    const totales = await this.conteo.totales(sesion, dias);
    if (totales !== 'sin-permiso') return totales;
    // La guarda ya lo revisó: dejó de ser operador en ese instante.
    throw new ExcepcionPublica(
      HttpStatus.FORBIDDEN,
      'Esto es solo para quien administra GesThorHotel',
      { codigo: 'consola.solo_operador' },
    );
  }
}
