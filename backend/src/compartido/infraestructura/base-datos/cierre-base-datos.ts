import { Inject, Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { CONEXION_BASE_DATOS, type ConexionBaseDatos } from './conexion-base-datos';

/** Cierra el pool cuando la aplicación se apaga (Render envía SIGTERM al redesplegar). */
@Injectable()
export class CierreBaseDatos implements OnApplicationShutdown {
  constructor(@Inject(CONEXION_BASE_DATOS) private readonly conexion: ConexionBaseDatos | null) {}

  async onApplicationShutdown(): Promise<void> {
    await this.conexion?.pool.end();
  }
}
