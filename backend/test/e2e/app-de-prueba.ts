import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type request from 'supertest';
import { AppModule } from '../../src/app.module';
import { configurarAplicacion } from '../../src/arranque/configurar-aplicacion';
import { CONEXION_BASE_DATOS } from '../../src/compartido/infraestructura/base-datos/conexion-base-datos';
import {
  CONFIGURACION,
  type Configuracion,
} from '../../src/compartido/infraestructura/configuracion/configuracion';

export const configuracionPrueba: Configuracion = {
  entorno: 'test',
  puerto: 0,
  nivelRegistro: 'silent',
  origenesCors: ['http://localhost:5173'],
  urlBaseDatos: undefined,
  urlBaseDatosDespachador: undefined,
  urlRedis: undefined,
  version: 'prueba',
  proxyDelante: 'render',
  dsnSentry: undefined,
};

/** Base de datos de mentira que siempre falla: la salud responde 503. */
export const conexionCaida = {
  pool: { query: () => Promise.reject(new Error('caída')), end: () => Promise.resolve() },
};

/** La app completa, configurada igual que en producción, con la conexión dada (null: sin base). */
export async function crearAppPrueba(conexion: unknown): Promise<INestApplication> {
  const modulo = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(CONFIGURACION)
    .useValue(configuracionPrueba)
    .overrideProvider(CONEXION_BASE_DATOS)
    .useValue(conexion)
    .compile();
  const app = modulo.createNestApplication({ bodyParser: false, logger: false });
  configurarAplicacion(app, configuracionPrueba);
  await app.init();
  return app;
}

export type Servidor = Parameters<typeof request>[0];
export const servidor = (app: INestApplication): Servidor => app.getHttpServer() as Servidor;
