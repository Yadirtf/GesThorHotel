import { Controller, Get, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';

/** Lo que ve la API de la red de quien llama. Solo devuelve datos de la propia petición. */
export interface RespuestaDiagnosticoRed {
  readonly ip: string | undefined;
  readonly ips: readonly string[];
  readonly xForwardedFor: string | undefined;
  readonly direccionSocket: string | undefined;
}

/**
 * TEMPORAL (#51): mide cuántos proxies hay delante de la API en Render.
 * Se elimina en el mismo sprint, en el PR que fija trust proxy con el valor medido.
 * Sin datos de otros usuarios. Límite bajo a propósito: con 5 peticiones por minuto se prueba que las cuotas son por IP real.
 */
@Controller({ path: 'diagnostico-red', version: '1' })
export class DiagnosticoRedController {
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Get()
  medir(@Req() peticion: Request): RespuestaDiagnosticoRed {
    const reenviado = peticion.headers['x-forwarded-for'];
    return {
      ip: peticion.ip,
      ips: peticion.ips,
      xForwardedFor: Array.isArray(reenviado) ? reenviado.join(', ') : reenviado,
      direccionSocket: peticion.socket.remoteAddress,
    };
  }
}
