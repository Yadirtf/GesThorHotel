import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ApiOkResponse, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { ApiErroresComunes } from '../../../compartido/presentacion/contrato/errores-comunes.decorador';
import { Publica } from '../../../compartido/presentacion/seguridad/con-sesion.decorador';
import { SoloBorde } from '../../../compartido/presentacion/seguridad/solo-borde.decorador';
import { ConsultarSalud } from '../aplicacion/consultar-salud';
import {
  type RespuestaSalud,
  type RespuestaVivo,
  aRespuestaSalud,
  esquemaRespuestaSalud,
  esquemaRespuestaVivo,
} from './respuesta-salud';

@ApiTags('salud')
@ApiErroresComunes()
@Publica()
@Controller({ path: 'salud', version: '1' })
export class SaludController {
  constructor(private readonly consultarSalud: ConsultarSalud) {}

  /** Vida del proceso: lo usa Render como health check. No toca dependencias. */
  @SkipThrottle()
  @Get('vivo')
  @ApiOkResponse({ description: 'El proceso está vivo', standardSchema: esquemaRespuestaVivo })
  vivo(): RespuestaVivo {
    return { estado: 'ok' };
  }

  /**
   * Canal con los Workers de borde: solo responde a peticiones firmadas con el secreto compartido.
   * El Worker salud-borde la llama cada 10 minutos para detectar secretos desalineados (ADR-0010).
   * Fuera del contrato público: el frontend nunca la usa.
   */
  @SoloBorde('salud-borde')
  @Get('borde')
  borde(): RespuestaVivo {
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
  async salud(@Res({ passthrough: true }) respuesta: Response): Promise<RespuestaSalud> {
    const informe = await this.consultarSalud.ejecutar();
    if (informe.estado === 'degradado') respuesta.status(HttpStatus.SERVICE_UNAVAILABLE);
    return aRespuestaSalud(informe);
  }
}
