import {
  type EventoGuardado,
  type EventoRecibido,
  GUARDA_MS,
  queToca,
  siguienteIntento,
} from '../dominio/entrega.js';
import { type AvisosDeEntrega } from './puertos/avisos.js';
import { type Recibo } from './puertos/buzones.js';
import { type MemoriaEvento } from './puertos/memoria-evento.js';
import { type Nucleo } from './puertos/nucleo.js';

/** La vida de un evento: se guarda, se entrega al núcleo hasta que conteste y a los 30 días se borra. */
export class EntregarEvento {
  constructor(
    private readonly memoria: MemoriaEvento,
    private readonly nucleo: Nucleo,
    private readonly avisos: AvisosDeEntrega,
    private readonly ahora: () => number,
  ) {}

  async recibir(evento: EventoRecibido): Promise<Recibo> {
    if (await this.memoria.leer()) return 'repetido';
    const recibidoEn = this.ahora();
    // La alarma primero: si falla lo segundo, suena sin evento, no hace nada y el reenvío entra limpio. Al revés
    // quedaría guardado sin quien lo entregue, y el reenvío se daría por repetido.
    await this.memoria.despertarEn(recibidoEn);
    await this.memoria.guardar({ ...evento, recibidoEn, intentos: [] });
    return 'recibido';
  }

  async despertar(): Promise<void> {
    const evento = await this.memoria.leer();
    if (!evento) return;
    const toca = queToca(evento, this.ahora());
    if (toca === 'borrar') return this.memoria.borrar();
    if (toca === 'entregar') return this.entregar(evento);
    await this.memoria.despertarEn(evento.recibidoEn + GUARDA_MS);
    if (toca === 'abandonar') this.avisos.abandonado(evento.transaccionId, evento.intentos.length);
  }

  private async entregar(evento: EventoGuardado): Promise<void> {
    const en = this.ahora();
    // Antes de llamar: si el proceso muere a mitad de camino, la alarma siguiente ya está puesta.
    await this.memoria.despertarEn(siguienteIntento(evento, en));
    const respuesta = await this.nucleo.avisar(evento.transaccionId);
    const intentos = [...evento.intentos, { en, respuesta }];
    await this.memoria.guardar({ ...evento, intentos });
    if (respuesta !== 'sin-respuesta') {
      await this.memoria.despertarEn(evento.recibidoEn + GUARDA_MS);
    }
    this.avisos.entregado(evento.transaccionId, respuesta, intentos.length);
  }
}
