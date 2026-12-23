import { type MemoriaEvento } from '../aplicacion/puertos/memoria-evento.js';
import { type EventoGuardado } from '../dominio/entrega.js';

const LLAVE = 'evento';

/** Lo que se usa del almacenamiento de un Durable Object. */
export type Almacen = Pick<DurableObjectStorage, 'get' | 'put' | 'setAlarm' | 'deleteAll'>;

export class MemoriaDurable implements MemoriaEvento {
  constructor(private readonly almacen: Almacen) {}

  async leer(): Promise<EventoGuardado | null> {
    return (await this.almacen.get<EventoGuardado>(LLAVE)) ?? null;
  }

  guardar(evento: EventoGuardado): Promise<void> {
    return this.almacen.put(LLAVE, evento);
  }

  despertarEn(momento: number): Promise<void> {
    return this.almacen.setAlarm(momento);
  }

  borrar(): Promise<void> {
    return this.almacen.deleteAll();
  }
}
