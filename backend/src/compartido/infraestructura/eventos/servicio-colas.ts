import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import {
  REPORTADOR_ERRORES,
  type ReportadorErrores,
} from '../../aplicacion/puertos/reportador-errores';
import { EJECUTOR_PLATAFORMA, type EjecutorPlataforma } from '../base-datos/ejecutor-plataforma';
import { CONFIGURACION, type Configuracion } from '../configuracion/configuracion';
import { type ColasEncendidas, encenderColas } from './encender-colas';
import { RegistroManejadores } from './registro-manejadores';

/**
 * Enciende las colas cuando hay rol de despachador y Redis, después de que cada módulo registró sus
 * manejadores. Sin alguno de los dos solo avisa: los eventos esperan en la outbox y no se pierden.
 */
@Injectable()
export class ServicioColas implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly registro = new Logger('Colas');
  private colas: ColasEncendidas | undefined;

  constructor(
    @Inject(EJECUTOR_PLATAFORMA) private readonly ejecutor: EjecutorPlataforma | null,
    @Inject(CONFIGURACION) private readonly configuracion: Configuracion,
    @Inject(REPORTADOR_ERRORES) private readonly reportador: ReportadorErrores,
    private readonly manejadores: RegistroManejadores,
  ) {}

  onApplicationBootstrap(): void {
    const manejadores = this.manejadores.cerrar();
    const { urlRedis } = this.configuracion;
    if (!this.ejecutor || !urlRedis) {
      this.registro.warn(
        'Colas apagadas: faltan DATABASE_URL_DESPACHADOR o REDIS_URL. Los eventos esperan en la outbox.',
      );
      return;
    }
    this.colas = encenderColas({
      ejecutor: this.ejecutor,
      urlRedis,
      manejadores,
      reportador: this.reportador,
      avisos: this.registro,
    });
    this.registro.log(`Colas encendidas con ${manejadores.length} manejador(es)`);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.colas?.apagar();
  }
}
