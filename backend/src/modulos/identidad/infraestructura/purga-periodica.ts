import { Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { BuclePeriodico } from '../../../compartido/infraestructura/tareas/bucle-periodico';
import type { PurgarAcceso } from '../aplicacion/purgar-acceso';

/** Filas por lote de cada tabla. */
export const LOTE_PURGA = 1000;

/**
 * Corre la purga de acceso (#153) en segundo plano: al arrancar, cada minuto mientras haya qué borrar y, sin
 * trabajo, cada vez más espaciado hasta una vez por hora. Sin la conexión de gesthor_sesion no arranca.
 */
export class PurgaPeriodica implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly bucle: BuclePeriodico | null;

  constructor(purgar: PurgarAcceso | null) {
    this.bucle =
      purgar === null
        ? null
        : new BuclePeriodico(() => purgar.ejecutar(), new Logger('PurgaAcceso'), {
            nombre: 'La purga de frenos y sesiones',
            intervaloMs: 60_000,
            intervaloMaximoMs: 3_600_000,
            lote: LOTE_PURGA,
          });
  }

  onApplicationBootstrap(): void {
    this.bucle?.iniciar();
  }

  async onApplicationShutdown(): Promise<void> {
    await this.bucle?.detener();
  }
}
