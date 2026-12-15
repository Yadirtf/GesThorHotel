import { ServicioSaturado } from '../../aplicacion/concurrencia/servicio-saturado';

export interface OpcionesSemaforo {
  /** Trabajos que corren a la vez. */
  readonly maximo: number;
  /** Trabajos que pueden esperar turno; el siguiente se rechaza de inmediato. */
  readonly enEspera: number;
  /** Lo más que un trabajo espera turno antes de rechazarse. */
  readonly esperaMs: number;
}

interface Turno {
  readonly pasar: () => void;
  temporizador?: ReturnType<typeof setTimeout>;
}

/**
 * Limita cuántos trabajos caros corren a la vez en esta instancia. Si la cola está llena o el turno tarda
 * demasiado, rechaza con ServicioSaturado (503 reintentable) en vez de agotar la memoria o el event loop.
 */
export class Semaforo {
  private activos = 0;
  private readonly cola: Turno[] = [];

  constructor(private readonly opciones: OpcionesSemaforo) {}

  /** Sin cupo ni lugar en la cola: el siguiente trabajo se rechazaría de inmediato. */
  lleno(): boolean {
    return this.activos >= this.opciones.maximo && this.cola.length >= this.opciones.enEspera;
  }

  async ejecutar<T>(trabajo: () => Promise<T>): Promise<T> {
    await this.entrar();
    try {
      return await trabajo();
    } finally {
      this.salir();
    }
  }

  private entrar(): Promise<void> {
    const { maximo, enEspera, esperaMs } = this.opciones;
    if (this.activos < maximo) {
      this.activos += 1;
      return Promise.resolve();
    }
    const segundos = Math.max(1, Math.ceil(esperaMs / 1000));
    if (this.cola.length >= enEspera) return Promise.reject(new ServicioSaturado(segundos));
    return new Promise((resolver, rechazar) => {
      const turno: Turno = {
        pasar: () => {
          clearTimeout(turno.temporizador);
          resolver();
        },
      };
      turno.temporizador = setTimeout(() => {
        const posicion = this.cola.indexOf(turno);
        if (posicion >= 0) this.cola.splice(posicion, 1);
        rechazar(new ServicioSaturado(segundos));
      }, esperaMs);
      this.cola.push(turno);
    });
  }

  /** El cupo pasa directo al siguiente en la cola; si no hay nadie, se libera. */
  private salir(): void {
    const siguiente = this.cola.shift();
    if (siguiente) siguiente.pasar();
    else this.activos -= 1;
  }
}
