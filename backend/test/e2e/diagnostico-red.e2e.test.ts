import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module';
import { configurarAplicacion } from '../../src/arranque/configurar-aplicacion';
import { CONEXION_BASE_DATOS } from '../../src/compartido/infraestructura/base-datos/conexion-base-datos';
import {
  CONFIGURACION,
  type Configuracion,
} from '../../src/compartido/infraestructura/configuracion/configuracion';

const configuracion: Configuracion = {
  entorno: 'test',
  puerto: 0,
  nivelRegistro: 'silent',
  origenesCors: [],
  urlBaseDatos: undefined,
  version: 'prueba',
};

type Servidor = Parameters<typeof request>[0];

describe('Diagnóstico de red temporal (e2e, #51)', () => {
  let app: INestApplication;
  afterEach(async () => app?.close());

  it('devuelve lo que la API ve de la red y limita a 5 por minuto', async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(CONFIGURACION)
      .useValue(configuracion)
      .overrideProvider(CONEXION_BASE_DATOS)
      .useValue(null)
      .compile();
    app = modulo.createNestApplication({ bodyParser: false, logger: false });
    configurarAplicacion(app, configuracion);
    await app.init();
    const servidor = app.getHttpServer() as Servidor;
    const respuesta = await request(servidor)
      .get('/api/v1/diagnostico-red')
      .set('X-Forwarded-For', '203.0.113.7')
      .expect(200);
    expect(respuesta.body).toMatchObject({ ip: '203.0.113.7', xForwardedFor: '203.0.113.7' });
    expect(typeof (respuesta.body as { direccionSocket: unknown }).direccionSocket).toBe('string');
    // La petición anterior contó para 203.0.113.7; estas cuentan para la IP local.
    for (let i = 0; i < 5; i++) await request(servidor).get('/api/v1/diagnostico-red').expect(200);
    await request(servidor).get('/api/v1/diagnostico-red').expect(429);
  });
});
