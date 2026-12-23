import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../../src/app.module';
import { configurarAplicacion } from '../../src/arranque/configurar-aplicacion';
import { VigilarTasaErrores } from '../../src/compartido/aplicacion/observabilidad/vigilar-tasa-errores';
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
  urlBaseDatosDespachador: undefined,
  urlBaseDatosSesion: undefined,
  urlRedis: undefined,
  version: 'prueba',
  secretosBorde: [],
  secretoTurnstile: undefined,
  wompi: { publica: '', privada: '', integridad: '' },
  dsnSentry: undefined,
  registroAbierto: false,
  llavesSesion: [],
  llavesCifradoIdentidad: ['ab'.repeat(32)],
  llavesDatosHuespedes: ['cd'.repeat(32)],
  huespedesAbiertos: true,
  proxyDelante: 'render',
};

type Servidor = Parameters<typeof request>[0];

describe('Observabilidad (e2e)', () => {
  let app: INestApplication;
  const registrar = vi.fn();
  afterEach(async () => app?.close());

  async function crearApp() {
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(CONFIGURACION)
      .useValue(configuracion)
      .overrideProvider(CONEXION_BASE_DATOS)
      .useValue(null)
      .overrideProvider(VigilarTasaErrores)
      .useValue({ registrar })
      .compile();
    app = modulo.createNestApplication({ bodyParser: false, logger: false });
    configurarAplicacion(app, configuracion);
    await app.init();
    return app.getHttpServer() as Servidor;
  }

  it('genera el id de petición en el servidor y lo expone por CORS', async () => {
    const servidor = await crearApp();
    const respuesta = await request(servidor)
      .get('/api/v1/salud/vivo')
      .set('Origin', 'http://localhost:5173')
      .set('X-Request-Id', 'frontend-12345')
      .expect(200);
    expect(respuesta.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    expect(respuesta.headers['access-control-expose-headers']).toMatch(/X-Request-Id/i);
  });

  it('crea un id nuevo si el recibido no es seguro', async () => {
    const servidor = await crearApp();
    const respuesta = await request(servidor)
      .get('/api/v1/salud/vivo')
      .set('X-Request-Id', 'inyección {"empresa_id":"x"}');
    expect(respuesta.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('cuenta el estado final de cada respuesta para vigilar los 5xx', async () => {
    const servidor = await crearApp();
    await request(servidor).get('/api/v1/salud/vivo').expect(200);
    await request(servidor).get('/api/v1/no-existe').expect(404);
    await vi.waitFor(() => {
      expect(registrar.mock.calls).toEqual([[200], [404]]);
    });
  });
});
