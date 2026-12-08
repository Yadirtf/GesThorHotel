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
  origenesCors: ['http://localhost:5173'],
  urlBaseDatos: undefined,
  version: 'prueba',
  proxyDelante: 'render',
  dsnSentry: undefined,
};

async function crearApp(conexion: unknown): Promise<INestApplication> {
  const modulo = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(CONFIGURACION)
    .useValue(configuracion)
    .overrideProvider(CONEXION_BASE_DATOS)
    .useValue(conexion)
    .compile();
  const app = modulo.createNestApplication({ bodyParser: false, logger: false });
  configurarAplicacion(app, configuracion);
  await app.init();
  return app;
}

type Servidor = Parameters<typeof request>[0];
const servidor = (app: INestApplication): Servidor => app.getHttpServer() as Servidor;

describe('API de salud (e2e)', () => {
  let app: INestApplication;
  afterEach(async () => app?.close());

  it('GET /api/v1/salud/vivo responde 200 con cabeceras de seguridad', async () => {
    app = await crearApp(null);
    const respuesta = await request(servidor(app)).get('/api/v1/salud/vivo').expect(200);
    expect(respuesta.body).toEqual({ estado: 'ok' });
    expect(respuesta.headers['x-powered-by']).toBeUndefined();
    expect(respuesta.headers['x-content-type-options']).toBe('nosniff');
  });

  it('GET /api/v1/salud informa base de datos no configurada', async () => {
    app = await crearApp(null);
    const respuesta = await request(servidor(app)).get('/api/v1/salud').expect(200);
    expect(respuesta.body).toMatchObject({
      estado: 'ok',
      version: 'prueba',
      dependencias: [{ nombre: 'base-datos', estado: 'no-configurado' }],
    });
  });

  it('GET /api/v1/salud responde 503 si la base de datos está caída', async () => {
    const caida = {
      pool: { query: () => Promise.reject(new Error('caída')), end: () => Promise.resolve() },
    };
    app = await crearApp(caida);
    const respuesta = await request(servidor(app)).get('/api/v1/salud').expect(503);
    expect(respuesta.body).toMatchObject({ estado: 'degradado' });
  });

  it('CORS solo permite los orígenes configurados', async () => {
    app = await crearApp(null);
    const permitido = await request(servidor(app))
      .get('/api/v1/salud/vivo')
      .set('Origin', 'http://localhost:5173');
    expect(permitido.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    const ajeno = await request(servidor(app))
      .get('/api/v1/salud/vivo')
      .set('Origin', 'https://atacante.example');
    expect(ajeno.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('limita GET /api/v1/salud a 30 peticiones por minuto, pero no /vivo', async () => {
    app = await crearApp(null);
    for (let i = 0; i < 30; i++) await request(servidor(app)).get('/api/v1/salud').expect(200);
    await request(servidor(app)).get('/api/v1/salud').expect(429);
    await request(servidor(app)).get('/api/v1/salud/vivo').expect(200);
  });

  it('cuerpos JSON inválidos o grandes responden con cabeceras de seguridad y sin detalles', async () => {
    app = await crearApp(null);
    const invalido = await request(servidor(app))
      .post('/api/v1/salud')
      .set('Content-Type', 'application/json')
      .send('{x');
    expect(invalido.status).toBe(400);
    expect(invalido.headers['x-content-type-options']).toBe('nosniff');
    expect(JSON.stringify(invalido.body)).not.toMatch(/position|Expected/);
    const grande = await request(servidor(app))
      .post('/api/v1/salud')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ x: 'a'.repeat(200_000) }));
    expect(grande.status).toBe(413);
  });

  it('rutas inexistentes devuelven 404 en JSON uniforme', async () => {
    app = await crearApp(null);
    const respuesta = await request(servidor(app)).get('/api/v1/nada').expect(404);
    expect(respuesta.body).toEqual({ estado: 404, mensaje: 'No encontramos lo que buscas.' });
  });
});
