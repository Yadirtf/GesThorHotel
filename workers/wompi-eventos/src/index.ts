import { DurableObject } from 'cloudflare:workers';
import { crearApp, crearEntrega, type Entorno } from './composicion.js';
import { type Recibo } from './aplicacion/puertos/buzones.js';
import { type EventoRecibido } from './dominio/entrega.js';

const app = crearApp();

/** Un evento de Wompi con su propio almacenamiento y su alarma. */
export class BuzonEvento extends DurableObject<Entorno> {
  private readonly entrega = crearEntrega(this.ctx.storage, this.env);

  recibir(evento: EventoRecibido): Promise<Recibo> {
    return this.entrega.recibir(evento);
  }

  override alarm(): Promise<void> {
    return this.entrega.despertar();
  }
}

export default {
  fetch: (peticion, entorno, contexto) => app.fetch(peticion, entorno, contexto),
} satisfies ExportedHandler<Entorno>;
