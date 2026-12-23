import { Controller, Get, type INestApplication, Req } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Request } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { configurarAplicacion } from '../../src/arranque/configurar-aplicacion';
import { VigilarTasaErrores } from '../../src/compartido/aplicacion/observabilidad/vigilar-tasa-errores';
import type { Configuracion } from '../../src/compartido/infraestructura/configuracion/configuracion';

/** Controlador solo de prueba: devuelve la IP que Express calcula con trust proxy. */
@Controller({ path: 'ip', version: '1' })
class ControladorIp {
  @Get()
  ip(@Req() peticion: Request): { ip: string | undefined } {
    return { ip: peticion.ip };
  }
}

const configuracion: Configuracion = {
  entorno: 'test',
  puerto: 0,
  nivelRegistro: 'silent',
  origenesCors: [],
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

type Servidor = Parameters<typeof request>[0];

/** Supertest llega por 127.0.0.1, que hace de proxy local de Render. */
describe('IP real del cliente detrás de Render (e2e, #51)', () => {
  let app: INestApplication;
  let servidor: Servidor;

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({
      controllers: [ControladorIp],
      providers: [{ provide: VigilarTasaErrores, useValue: { registrar: () => undefined } }],
    }).compile();
    app = modulo.createNestApplication({ bodyParser: false, logger: false });
    configurarAplicacion(app, configuracion);
    await app.init();
    servidor = app.getHttpServer() as Servidor;
  });
  afterAll(async () => app.close());

  const ipCon = async (xff: string) =>
    ((await request(servidor).get('/api/v1/ip').set('X-Forwarded-For', xff)).body as { ip: string })
      .ip;

  it('toma al cliente que Cloudflare agregó e ignora lo que el cliente inventó', async () => {
    expect(await ipCon('198.51.100.66, 203.0.113.7, 104.23.209.70, 10.28.177.12')).toBe(
      '203.0.113.7',
    );
  });

  it('falla cerrada si falta el salto de Cloudflare: usa quien conectó al balanceador', async () => {
    // Sin Cloudflare, 203.0.113.7 es lo que el balanceador vio conectarse; 198.51.100.66 lo inventó el cliente.
    expect(await ipCon('198.51.100.66, 203.0.113.7, 10.28.177.12')).toBe('203.0.113.7');
  });

  it('un atacante detrás de un Worker de Cloudflare no logra que se lea su cabecera', async () => {
    expect(await ipCon('198.51.100.66, 104.16.0.9, 104.23.209.70, 10.28.177.12')).toBe(
      '104.16.0.9',
    );
  });
});
