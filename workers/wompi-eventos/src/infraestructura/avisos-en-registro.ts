import { type Registro } from '@gesthor/borde';
import {
  type AvisosDeEntrega,
  type AvisosDeRecepcion,
  type MotivoRechazo,
} from '../aplicacion/puertos/avisos.js';

export class AvisosEnRegistro implements AvisosDeEntrega, AvisosDeRecepcion {
  constructor(private readonly registro: Registro) {}

  entregado(transaccionId: string, respuesta: string, intentos: number): void {
    const nivel = respuesta === 'atendido' ? 'info' : 'aviso';
    this.registro.escribir(nivel, 'Evento de Wompi', { transaccionId, respuesta, intentos });
  }

  abandonado(transaccionId: string, intentos: number): void {
    this.registro.escribir('error', 'Evento de Wompi sin entregar: revisar el pago', {
      transaccionId,
      intentos,
    });
  }

  rechazado(motivo: MotivoRechazo): void {
    this.registro.escribir('aviso', 'Evento rechazado', { motivo });
  }

  ilegible(): void {
    this.registro.escribir('error', 'Wompi cambió lo que firma: los pagos no se confirman solos');
  }
}
