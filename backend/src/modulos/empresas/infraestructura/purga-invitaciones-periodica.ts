import { Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { BuclePeriodico } from '../../../compartido/infraestructura/tareas/bucle-periodico';
import type { PurgarInvitaciones } from '../aplicacion/purgar-invitaciones';

/** Invitaciones por vuelta. */
export const LOTE_PURGA_INVITACIONES = 500;

/**
 * Corre el retiro de invitaciones vencidas (#170) en segundo plano: al arrancar y, sin trabajo, cada vez más
 * espaciado hasta una vez por hora. Sin base de datos no arranca.
 */
export class PurgaInvitacionesPeriodica implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly bucle: BuclePeriodico | null;

  constructor(purgar: PurgarInvitaciones | null) {
    this.bucle =
      purgar === null
        ? null
        : new BuclePeriodico(() => purgar.ejecutar(), new Logger('PurgaInvitaciones'), {
            nombre: 'El retiro de invitaciones vencidas',
            intervaloMs: 60_000,
            intervaloMaximoMs: 3_600_000,
            lote: LOTE_PURGA_INVITACIONES,
          });
  }

  onApplicationBootstrap(): void {
    this.bucle?.iniciar();
  }

  async onApplicationShutdown(): Promise<void> {
    await this.bucle?.detener();
  }
}
