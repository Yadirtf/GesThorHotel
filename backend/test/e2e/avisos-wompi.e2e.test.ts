import type { INestApplication } from '@nestjs/common';
import { derivarLlaveDeServicio, firmarPeticion } from '@gesthor/firma-borde';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AtenderAviso } from '../../src/modulos/cobros/aplicacion/atender-aviso';
import { configuracionPrueba, crearAppPrueba, servidor } from './app-de-prueba';

const MAESTRO = 'v'.repeat(40);
const RUTA = '/api/v1/borde/wompi/transacciones';
const AVISO = { transaccionId: '1234-1610641025-49201' };

let app: INestApplication;
afterEach(async () => {
  vi.restoreAllMocks();
  await app.close();
});

async function enviar(cuerpo: unknown, emisor = 'wompi-eventos') {
  const texto = JSON.stringify(cuerpo);
  const firma = await firmarPeticion(
    { metodo: 'POST', ruta: RUTA, cuerpo: texto },
    {
      secreto: await derivarLlaveDeServicio(MAESTRO, emisor),
      emisor,
      destino: 'nucleo',
      ahora: Date.now() / 1000,
    },
  );
  if (!firma.ok) throw new Error(firma.error);
  return request(servidor(app))
    .post(RUTA)
    .set('content-type', 'application/json')
    .set('x-gesthor-firma', firma.valor)
    .send(texto);
}

describe('avisos de Wompi (e2e)', () => {
  it('solo el Worker wompi-eventos, con su firma, puede avisar', async () => {
    app = await crearAppPrueba(null, { ...configuracionPrueba, secretosBorde: [MAESTRO] });
    const atender = vi.spyOn(app.get(AtenderAviso), 'ejecutar').mockResolvedValue('atendido');
    await request(servidor(app)).post(RUTA).send(AVISO).expect(401);
    expect((await enviar(AVISO, 'salud-borde')).status).toBe(401);
    expect(atender).not.toHaveBeenCalled();
    expect((await enviar(AVISO)).body).toEqual({ resultado: 'atendido' });
  });

  it('dice si hay que insistir: 200 no, 503 sí', async () => {
    app = await crearAppPrueba(null, { ...configuracionPrueba, secretosBorde: [MAESTRO] });
    const atender = vi.spyOn(app.get(AtenderAviso), 'ejecutar').mockResolvedValue('desconocido');
    expect((await enviar(AVISO)).status).toBe(200);
    atender.mockResolvedValue('sin-respuesta');
    expect((await enviar(AVISO)).status).toBe(503);
  });

  it.each([{}, { transaccionId: '../otra' }, { ...AVISO, estado: 'aprobado' }])(
    'rechaza %j',
    async (cuerpo) => {
      app = await crearAppPrueba(null, { ...configuracionPrueba, secretosBorde: [MAESTRO] });
      expect((await enviar(cuerpo)).status).toBe(400);
    },
  );
});
