import { Global, Logger, Module } from '@nestjs/common';
import { CANAL_AVISOS, type CanalAvisos } from '../../aplicacion/puertos/avisos';
import { conAvisos } from '../avisos/ejecutor-con-avisos';
import { CONFIGURACION, type Configuracion } from '../configuracion/configuracion';
import { CierreBaseDatos } from './cierre-base-datos';
import { comprobarConexion } from './comprobar-conexion';
import {
  CONEXION_BASE_DATOS,
  CONEXION_DESPACHADOR,
  CONEXION_SESION,
  type ConexionBaseDatos,
} from './conexion-base-datos';
import { crearConexion } from './crear-conexion';
import { ejecutarEnEmpresa } from './ejecutar-en-empresa';
import { crearEjecutorIdentidad, EJECUTOR_IDENTIDAD, EJECUTOR_SESION } from './ejecutor-identidad';
import { crearEjecutorPlataforma } from './crear-ejecutor-plataforma';
import { EJECUTOR_PLATAFORMA } from './ejecutor-plataforma';
import { VerificacionRol } from './verificacion-rol';
import { VerificacionRolSesion } from './verificacion-rol-sesion';
import {
  COMPROBAR_BASE_DATOS,
  type ComprobarBaseDatos,
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from './ejecutor-empresa';

const registro = new Logger('BaseDatos');
const registrarErrorInactivo = (error: Error): void =>
  registro.warn(`Conexión inactiva cerrada: ${error.message}`);

/**
 * El pool no sale de aquí: los módulos reciben EJECUTOR_EMPRESA, que siempre fija el contexto de
 * empresa, y la sonda de salud recibe COMPROBAR_BASE_DATOS. dependency-cruiser lo hace cumplir.
 */
@Global()
@Module({
  providers: [
    {
      provide: CONEXION_BASE_DATOS,
      inject: [CONFIGURACION],
      useFactory: (configuracion: Configuracion) =>
        configuracion.urlBaseDatos
          ? crearConexion(configuracion.urlBaseDatos, { alErrorInactivo: registrarErrorInactivo })
          : null,
    },
    {
      provide: CONEXION_DESPACHADOR,
      inject: [CONFIGURACION],
      useFactory: (configuracion: Configuracion) =>
        configuracion.urlBaseDatosDespachador
          ? crearConexion(configuracion.urlBaseDatosDespachador, {
              maximoConexiones: 3,
              alErrorInactivo: registrarErrorInactivo,
            })
          : null,
    },
    {
      provide: CONEXION_SESION,
      inject: [CONFIGURACION],
      useFactory: (configuracion: Configuracion) =>
        configuracion.urlBaseDatosSesion
          ? crearConexion(configuracion.urlBaseDatosSesion, {
              maximoConexiones: 3,
              alErrorInactivo: registrarErrorInactivo,
            })
          : null,
    },
    {
      provide: EJECUTOR_SESION,
      inject: [CONEXION_SESION],
      useFactory: (conexion: ConexionBaseDatos | null) =>
        conexion ? crearEjecutorIdentidad(conexion) : null,
    },
    {
      provide: EJECUTOR_PLATAFORMA,
      inject: [CONEXION_DESPACHADOR],
      useFactory: (conexion: ConexionBaseDatos | null) =>
        crearEjecutorPlataforma(conexion, registro),
    },
    {
      provide: EJECUTOR_EMPRESA,
      inject: [CONEXION_BASE_DATOS, CANAL_AVISOS],
      useFactory: (
        conexion: ConexionBaseDatos | null,
        canal: CanalAvisos,
      ): EjecutorEmpresa | null =>
        conexion &&
        conAvisos(
          { ejecutar: (contexto, trabajo) => ejecutarEnEmpresa(conexion, contexto, trabajo) },
          canal,
        ),
    },
    {
      provide: EJECUTOR_IDENTIDAD,
      inject: [CONEXION_BASE_DATOS],
      useFactory: (conexion: ConexionBaseDatos | null) =>
        conexion ? crearEjecutorIdentidad(conexion) : null,
    },
    {
      provide: COMPROBAR_BASE_DATOS,
      inject: [CONEXION_BASE_DATOS],
      useFactory: (conexion: ConexionBaseDatos | null): ComprobarBaseDatos =>
        conexion && (() => comprobarConexion(conexion)),
    },
    CierreBaseDatos,
    VerificacionRol,
    VerificacionRolSesion,
  ],
  exports: [
    EJECUTOR_EMPRESA,
    EJECUTOR_IDENTIDAD,
    EJECUTOR_SESION,
    EJECUTOR_PLATAFORMA,
    COMPROBAR_BASE_DATOS,
  ],
})
export class BaseDatosModule {}
