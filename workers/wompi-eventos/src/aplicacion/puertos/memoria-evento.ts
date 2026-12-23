import { type EventoGuardado } from '../../dominio/entrega.js';

/** Lo que recuerda el buzón de un solo evento, y su alarma. */
export interface MemoriaEvento {
  leer(): Promise<EventoGuardado | null>;
  guardar(evento: EventoGuardado): Promise<void>;
  despertarEn(momento: number): Promise<void>;
  borrar(): Promise<void>;
}
