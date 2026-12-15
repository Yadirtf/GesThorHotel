import { Inject, Injectable, type OnApplicationShutdown } from '@nestjs/common';
import {
  CONEXION_BASE_DATOS,
  CONEXION_DESPACHADOR,
  CONEXION_SESION,
  type ConexionBaseDatos,
} from './conexion-base-datos';

/** Cierra los pools cuando la aplicación se apaga (Render envía SIGTERM al redesplegar). */
@Injectable()
export class CierreBaseDatos implements OnApplicationShutdown {
  constructor(
    @Inject(CONEXION_BASE_DATOS) private readonly conexion: ConexionBaseDatos | null,
    @Inject(CONEXION_DESPACHADOR) private readonly despachador: ConexionBaseDatos | null,
    @Inject(CONEXION_SESION) private readonly sesion: ConexionBaseDatos | null,
  ) {}

  async onApplicationShutdown(): Promise<void> {
    await Promise.all([
      this.conexion?.pool.end(),
      this.despachador?.pool.end(),
      this.sesion?.pool.end(),
    ]);
  }
}
