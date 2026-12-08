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
  proxyDelante: 'render',
};

type Servidor = Parameters<typeof request>[0];

describe('Diagnóstico de red temporal (e2e, #51)', () => {
  let app: INestApplication;
  afterEach(async () => app?.close());

  it('toma la IP real tras 3 proxies, ignora X-Forwarded-For falsos y separa cuotas por cliente', async () => {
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
    // Como en Render: cliente, Cloudflare y balanceador en X-Forwarded-For, y el proxy local
    // como socket (127.0.0.1). Lo que el cliente invente a la izquierda no cuenta.
    const cadena = (cliente: string) => `198.51.100.66, ${cliente}, 104.23.209.70, 10.28.177.12`;
    const respuesta = await request(servidor)
      .get('/api/v1/diagnostico-red')
      .set('X-Forwarded-For', cadena('203.0.113.7'))
      .expect(200);
    expect(respuesta.body).toMatchObject({ ip: '203.0.113.7' });
    expect(typeof (respuesta.body as { direccionSocket: unknown }).direccionSocket).toBe('string');
    // Cuatro más del mismo cliente, cada una con otra IP falsa a la izquierda: comparten cuota.
    for (let i = 0; i < 4; i++) {
      await request(servidor)
        .get('/api/v1/diagnostico-red')
        .set('X-Forwarded-For', `192.0.2.${i}, 203.0.113.7, 104.23.209.70, 10.28.177.12`)
        .expect(200);
    }
    await request(servidor)
      .get('/api/v1/diagnostico-red')
      .set('X-Forwarded-For', cadena('203.0.113.7'))
      .expect(429);
    // Otro cliente real conserva su propia cuota.
    await request(servidor)
      .get('/api/v1/diagnostico-red')
      .set('X-Forwarded-For', cadena('203.0.113.99'))
      .expect(200);
  });
});
