import { type ClienteFirmado } from '@gesthor/borde';
import { type Nucleo } from '../aplicacion/puertos/nucleo.js';
import { type RespuestaEntrega } from '../dominio/entrega.js';

export const RUTA_TRANSACCIONES = '/api/v1/borde/wompi/transacciones';

export class NucleoFirmado implements Nucleo {
  constructor(private readonly cliente: ClienteFirmado) {}

  async avisar(transaccionId: string): Promise<RespuestaEntrega> {
    const r = await this.cliente.solicitar('POST', RUTA_TRANSACCIONES, { transaccionId });
    // También se insiste con un 401 o un 400: son una llave o una versión que se corrige con otro despliegue.
    if (!r.ok || r.valor.estado !== 200) return 'sin-respuesta';
    const { cuerpo } = r.valor;
    const resultado =
      typeof cuerpo === 'object' && cuerpo !== null && 'resultado' in cuerpo && cuerpo.resultado;
    return resultado === 'atendido' || resultado === 'desconocido' ? resultado : 'sin-respuesta';
  }
}
