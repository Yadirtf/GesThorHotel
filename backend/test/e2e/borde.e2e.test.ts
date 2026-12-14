import { Body, Controller, type INestApplication, Post, UseGuards } from '@nestjs/common';
import { firmarPeticion } from '@gesthor/firma-borde';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { FirmaBordeGuard } from '../../src/compartido/presentacion/seguridad/firma-borde.guard';
import { configuracionPrueba, crearAppPrueba, servidor } from './app-de-prueba';

const SECRETO = 'v'.repeat(40);
const ANTERIOR = 'a'.repeat(40);
const RUTA = '/api/v1/salud/borde';

/** Ruta POST solo de prueba: demuestra que la firma cubre el cuerpo crudo exacto. */
@Controller({ path: 'prueba-borde', version: '1' })
class EcoFirmadoController {
  @UseGuards(FirmaBordeGuard)
  @Post()
  eco(@Body() cuerpo: unknown): unknown {
    return { recibido: cuerpo };
  }
}

async function firma(
  metodo: string,
  ruta: string,
  cuerpo = '',
  secreto = SECRETO,
  ahora = Date.now() / 1000,
) {
  const r = await firmarPeticion({ metodo, ruta, cuerpo }, { secreto, ahora });
  if (!r.ok) throw new Error(r.error);
  return r.valor;
}

describe('Canal firmado con los Workers de borde (e2e)', () => {
  let app: INestApplication;
  afterEach(async () => app?.close());

  const crear = (secretosBorde: string[] = [SECRETO, ANTERIOR]) =>
    crearAppPrueba(null, { ...configuracionPrueba, secretosBorde }, [EcoFirmadoController]);

  it('una petición firmada con el secreto vigente o el anterior responde 200', async () => {
    app = await crear();
    for (const secreto of [SECRETO, ANTERIOR]) {
      const r = await request(servidor(app))
        .get(RUTA)
        .set('x-gesthor-firma', await firma('GET', RUTA, '', secreto))
        .expect(200);
      expect(r.body).toEqual({ estado: 'ok' });
    }
  });

  it.each([
    ['sin firma', undefined],
    ['con una firma basura', 't=1,n=xxxxxxxxxxxxxxxx,v1=00'],
  ])('%s responde 401 uniforme, sin decir el motivo', async (_, cabecera) => {
    app = await crear();
    const peticion = request(servidor(app)).get(RUTA);
    if (cabecera) void peticion.set('x-gesthor-firma', cabecera);
    const r = await peticion.expect(401);
    expect(r.body).toEqual({ estado: 401, mensaje: expect.any(String) as string });
    expect(JSON.stringify(r.body)).not.toMatch(/firma|nonce|secreto/i);
  });

  it('rechaza otro secreto, una firma vieja y una firma de otra ruta', async () => {
    app = await crear();
    const casos = [
      await firma('GET', RUTA, '', 'o'.repeat(40)),
      await firma('GET', RUTA, '', SECRETO, Date.now() / 1000 - 600),
      await firma('GET', `${RUTA}?x=1`),
      await firma('POST', RUTA),
    ];
    for (const cabecera of casos) {
      await request(servidor(app)).get(RUTA).set('x-gesthor-firma', cabecera).expect(401);
    }
  });

  it('rechaza la repetición exacta de una petición ya aceptada', async () => {
    app = await crear();
    const cabecera = await firma('GET', RUTA);
    await request(servidor(app)).get(RUTA).set('x-gesthor-firma', cabecera).expect(200);
    await request(servidor(app)).get(RUTA).set('x-gesthor-firma', cabecera).expect(401);
  });

  it('sin secreto configurado falla cerrado aunque la firma sea correcta', async () => {
    app = await crear([]);
    await request(servidor(app))
      .get(RUTA)
      .set('x-gesthor-firma', await firma('GET', RUTA))
      .expect(401);
  });

  it('la firma cubre el cuerpo crudo exacto de un POST', async () => {
    app = await crear();
    const ruta = '/api/v1/prueba-borde';
    const cuerpo = '{"monto":"125000.50","nota":"ñandú"}';
    const ok = await request(servidor(app))
      .post(ruta)
      .set('content-type', 'application/json')
      .set('x-gesthor-firma', await firma('POST', ruta, cuerpo))
      .send(cuerpo)
      .expect(201);
    expect(ok.body).toEqual({ recibido: { monto: '125000.50', nota: 'ñandú' } });
    // Mismo JSON con otro espaciado: otros bytes, otra firma.
    await request(servidor(app))
      .post(ruta)
      .set('content-type', 'application/json')
      .set('x-gesthor-firma', await firma('POST', ruta, cuerpo))
      .send('{ "monto": "125000.50", "nota": "ñandú" }')
      .expect(401);
  });

  it('la ruta no aparece en el contrato público (openapi.json, verificado contra el código en contrato.e2e)', async () => {
    const { default: contrato } = await import('../../openapi.json');
    expect(Object.keys(contrato.paths)).not.toContain(RUTA);
  });
});
