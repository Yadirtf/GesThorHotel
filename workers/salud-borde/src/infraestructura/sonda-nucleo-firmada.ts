import { type ClienteFirmado } from '@gesthor/borde';
import { type RespuestaSonda, type SondaNucleo } from '../aplicacion/puertos/sonda-nucleo.js';

/** Ruta del núcleo que solo responde a peticiones firmadas por el borde. */
export const RUTA_SALUD_BORDE = '/api/v1/salud/borde';

export class SondaNucleoFirmada implements SondaNucleo {
  constructor(private readonly cliente: ClienteFirmado) {}

  async comprobar(): Promise<RespuestaSonda> {
    const resultado = await this.cliente.solicitar('GET', RUTA_SALUD_BORDE);
    if (!resultado.ok) return { tipo: 'sin-respuesta' };
    return {
      tipo: 'respuesta',
      estadoHttp: resultado.valor.estado,
      cuerpo: resultado.valor.cuerpo,
    };
  }
}
