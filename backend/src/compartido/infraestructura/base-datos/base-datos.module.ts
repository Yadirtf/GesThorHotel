import { Global, Module } from '@nestjs/common';
import { CONFIGURACION, type Configuracion } from '../configuracion/configuracion';
import { CierreBaseDatos } from './cierre-base-datos';
import { CONEXION_BASE_DATOS } from './conexion-base-datos';
import { crearConexion } from './crear-conexion';

@Global()
@Module({
  providers: [
    {
      provide: CONEXION_BASE_DATOS,
      inject: [CONFIGURACION],
      useFactory: (configuracion: Configuracion) =>
        configuracion.urlBaseDatos ? crearConexion(configuracion.urlBaseDatos) : null,
    },
    CierreBaseDatos,
  ],
  exports: [CONEXION_BASE_DATOS],
})
export class BaseDatosModule {}
