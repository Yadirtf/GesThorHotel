import { Global, Inject, Logger, Module, type OnApplicationShutdown } from '@nestjs/common';
import { CANAL_AVISOS, type CanalAvisos } from '../../aplicacion/puertos/avisos';
import { CONFIGURACION, type Configuracion } from '../configuracion/configuracion';
import { CanalLocal } from './canal-local';
import { CanalRedis } from './canal-redis';

const registro = new Logger('Avisos');
const avisar = (mensaje: string): void => registro.warn(mensaje);

/** El canal de los cambios en vivo (ADR-0023). Sin Redis solo avisa a los equipos de esta instancia. */
@Global()
@Module({
  providers: [
    {
      provide: CANAL_AVISOS,
      inject: [CONFIGURACION],
      useFactory: ({ urlRedis }: Configuracion): CanalAvisos => {
        const local = new CanalLocal(avisar);
        return urlRedis ? new CanalRedis(urlRedis, local, avisar) : local;
      },
    },
  ],
  exports: [CANAL_AVISOS],
})
export class AvisosModule implements OnApplicationShutdown {
  constructor(@Inject(CANAL_AVISOS) private readonly canal: CanalAvisos) {}

  onApplicationShutdown(): void {
    if (this.canal instanceof CanalRedis) this.canal.cerrar();
  }
}
