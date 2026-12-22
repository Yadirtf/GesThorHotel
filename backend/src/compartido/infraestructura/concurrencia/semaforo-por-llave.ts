import { type OpcionesSemaforo, Semaforo } from './semaforo';

/**
 * Un semáforo por llave (p. ej. por sede). Va antes de pedir una conexión: quien espera un bloqueo de la base
 * ocupa una del pool, y una ráfaga sobre una sola sede dejaría sin conexiones a los demás hoteles. Una llave sin
 * trabajos se olvida, así el mapa no crece.
 */
export class SemaforoPorLlave {
  private readonly vivos = new Map<string, { readonly semaforo: Semaforo; usos: number }>();

  constructor(private readonly opciones: OpcionesSemaforo) {}

  async ejecutar<T>(llave: string, trabajo: () => Promise<T>): Promise<T> {
    const vivo = this.vivos.get(llave) ?? { semaforo: new Semaforo(this.opciones), usos: 0 };
    this.vivos.set(llave, vivo);
    vivo.usos += 1;
    try {
      return await vivo.semaforo.ejecutar(trabajo);
    } finally {
      vivo.usos -= 1;
      if (vivo.usos === 0) this.vivos.delete(llave);
    }
  }

  /** Llaves con trabajo en curso o en espera. */
  get llaves(): number {
    return this.vivos.size;
  }
}
