// Bucle de tareas periódicas de infraestructura: sigue de inmediato si hay trabajo y se espacia si no.
interface Avisos {
  warn(mensaje: string): void;
}

export interface OpcionesBucle {
  /** Nombre para los avisos. */
  readonly nombre: string;
  /** Espera tras una vuelta con trabajo. */
  readonly intervaloMs: number;
  /** Sin trabajo la espera se duplica hasta este tope; con fallos, hasta 1 minuto (o este, si es mayor). */
  readonly intervaloMaximoMs: number;
  /** Si la tarea procesa un lote completo, la siguiente vuelta va sin espera. */
  readonly lote: number;
}

/**
 * Corre una tarea periódica que devuelve cuánto procesó: sigue de inmediato si el lote salió lleno, espera
 * cada vez más mientras no haya trabajo (así no tiene la base despierta de balde) y retrocede si falla.
 * El temporizador no retiene el proceso.
 */
export class BuclePeriodico {
  private temporizador: NodeJS.Timeout | undefined;
  private enCurso: Promise<void> = Promise.resolve();
  private detenido = true;
  private espera: number;
  private fallosSeguidos = 0;

  constructor(
    private readonly tarea: () => Promise<number>,
    private readonly avisos: Avisos,
    private readonly opciones: OpcionesBucle,
  ) {
    this.espera = opciones.intervaloMs;
  }

  iniciar(): void {
    this.detenido = false;
    this.programar(0);
  }

  async detener(): Promise<void> {
    this.detenido = true;
    clearTimeout(this.temporizador);
    await this.enCurso;
  }

  private programar(esperaMs: number): void {
    if (this.detenido) return;
    this.temporizador = setTimeout(() => {
      this.enCurso = this.vuelta();
    }, esperaMs);
    this.temporizador.unref();
  }

  private async vuelta(): Promise<void> {
    const { intervaloMs, intervaloMaximoMs, lote, nombre } = this.opciones;
    try {
      const hechos = await this.tarea();
      this.fallosSeguidos = 0;
      this.espera = hechos > 0 ? intervaloMs : Math.min(this.espera * 2, intervaloMaximoMs);
      this.programar(hechos >= lote ? 0 : this.espera);
    } catch (error) {
      this.fallosSeguidos += 1;
      const tope = Math.max(60_000, intervaloMaximoMs);
      this.avisos.warn(`${nombre} falló: ${(error as Error).name}`);
      this.programar(Math.min(intervaloMs * 2 ** this.fallosSeguidos, tope));
    }
  }
}
