import { Logger, type OnApplicationShutdown } from '@nestjs/common';
import { fueraDePeticion } from '../../../compartido/infraestructura/observabilidad/contexto-peticion';
import type { AgendaDeFines } from '../aplicacion/puertos/soportes';

/** Un poco después, para que la base ya lo vea vencido aunque los dos relojes no coincidan. */
const MARGEN_MS = 5_000;

/**
 * Un temporizador de un solo uso por acceso de soporte abierto en esta instancia (#118). Si la API se reinicia, lo
 * anota la purga de cada hora, con la hora real.
 */
export class AgendaEnMemoria implements AgendaDeFines, OnApplicationShutdown {
  private readonly registro = new Logger('Soporte');
  private readonly pendientes = new Set<NodeJS.Timeout>();
  private readonly enCurso = new Set<Promise<void>>();

  constructor(private readonly terminarVencidos: () => Promise<unknown>) {}

  alVencer(venceEn: Date): void {
    const espera = Math.max(0, venceEn.getTime() - Date.now()) + MARGEN_MS;
    // Fuera de la petición que lo abrió: el fin no se pidió desde ese equipo.
    const plazo = fueraDePeticion(() =>
      setTimeout(() => {
        this.pendientes.delete(plazo);
        const tarea = this.terminar().finally(() => this.enCurso.delete(tarea));
        this.enCurso.add(tarea);
      }, espera),
    );
    plazo.unref();
    this.pendientes.add(plazo);
  }

  async onApplicationShutdown(): Promise<void> {
    for (const plazo of this.pendientes) clearTimeout(plazo);
    this.pendientes.clear();
    await Promise.all(this.enCurso);
  }

  private async terminar(): Promise<void> {
    try {
      await this.terminarVencidos();
    } catch (error) {
      this.registro.warn(
        `No se pudo anotar el fin de un acceso: ${error instanceof Error ? error.name : 'Error'}`,
      );
    }
  }
}
