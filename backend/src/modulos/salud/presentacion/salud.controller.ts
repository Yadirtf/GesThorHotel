import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ApiOkResponse, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { ApiErroresComunes } from '../../../compartido/presentacion/contrato/esquema-error-api';
import { ConsultarSalud } from '../aplicacion/consultar-salud';
import {
  type RespuestaSalud,
  aRespuestaSalud,
  esquemaRespuestaSalud,
  esquemaRespuestaVivo,
} from './respuesta-salud';

@ApiTags('salud')
@Controller({ path: 'salud', version: '1' })
export class SaludController {
  constructor(private readonly consultarSalud: ConsultarSalud) {}

  /** Vida del proceso: lo usa Render como health check. No toca dependencias. */
  @SkipThrottle()
  @Get('vivo')
  @ApiOkResponse({ description: 'El proceso está vivo', standardSchema: esquemaRespuestaVivo })
  vivo(): { estado: 'ok' } {
    return { estado: 'ok' };
  }

  /** Disponibilidad completa: 200 si todo responde, 503 si alguna dependencia está caída. */
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get()
  @ApiOkResponse({ description: 'Todo responde', standardSchema: esquemaRespuestaSalud })
  @ApiServiceUnavailableResponse({
    description: 'Alguna dependencia está caída',
    standardSchema: esquemaRespuestaSalud,
  })
  @ApiErroresComunes()
  async salud(@Res({ passthrough: true }) respuesta: Response): Promise<RespuestaSalud> {
    const informe = await this.consultarSalud.ejecutar();
    if (informe.estado === 'degradado') respuesta.status(HttpStatus.SERVICE_UNAVAILABLE);
    return aRespuestaSalud(informe);
  }
}
