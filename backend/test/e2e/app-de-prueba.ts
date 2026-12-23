import type { INestApplication, Type } from '@nestjs/common';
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
  urlBaseDatosSesion: undefined,
  urlRedis: undefined,
  version: 'prueba',
  proxyDelante: 'render',
  secretosBorde: [],
  secretoTurnstile: undefined,
  wompi: { publica: '', privada: '', integridad: '' },
  dsnSentry: undefined,
  registroAbierto: false,
  llavesSesion: [],
  llavesCifradoIdentidad: ['ab'.repeat(32)],
  llavesDatosHuespedes: ['cd'.repeat(32)],
  huespedesAbiertos: true,
};

/** Base de datos de mentira que siempre falla: la salud responde 503. */
export const conexionCaida = {
  pool: { query: () => Promise.reject(new Error('caída')), end: () => Promise.resolve() },
};

/** La app completa, configurada igual que en producción, con la conexión dada (null: sin base). */
export async function crearAppPrueba(
  conexion: unknown,
  configuracion: Configuracion = configuracionPrueba,
  controladoresExtra: Type[] = [],
  reemplazos: readonly { provide: symbol | Type; useValue: unknown }[] = [],
): Promise<INestApplication> {
  let armado = Test.createTestingModule({
    imports: [AppModule],
    controllers: controladoresExtra,
  })
    .overrideProvider(CONFIGURACION)
    .useValue(configuracion)
    .overrideProvider(CONEXION_BASE_DATOS)
    .useValue(conexion);
  for (const { provide, useValue } of reemplazos) {
    armado = armado.overrideProvider(provide).useValue(useValue);
  }
  const modulo = await armado.compile();
  const app = modulo.createNestApplication({ bodyParser: false, rawBody: true, logger: false });
  configurarAplicacion(app, configuracion);
  await app.init();
  return app;
}

export type Servidor = Parameters<typeof request>[0];
export const servidor = (app: INestApplication): Servidor => app.getHttpServer() as Servidor;
