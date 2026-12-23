import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearApp, crearEntrega, type Entorno } from '../../src/composicion.js';
import { type EventoGuardado, type EventoRecibido } from '../../src/dominio/entrega.js';
import { eventoDeWompi, SECRETO_EVENTOS, TX } from './apoyo.js';

const errores = vi.spyOn(console, 'error');
const salida = vi.spyOn(console, 'log');
const recibidos = new Map<string, EventoRecibido>();
const entorno: Entorno = {
  NUCLEO_URL: 'https://api.gesthor.test',
  SECRETO_NUCLEO: 'n'.repeat(64),
  WOMPI_SECRETO_EVENTOS: SECRETO_EVENTOS,
  BUZONES: {
    getByName: (nombre) => ({
      recibir: (evento) => {
        const repetido = recibidos.has(nombre);
        if (!repetido) recibidos.set(nombre, evento);
        return Promise.resolve(repetido ? 'repetido' : 'recibido');
      },
    }),
  },
};
const enviar = (body: string, env = entorno) =>
  crearApp().request('/eventos', { method: 'POST', body }, env);

beforeEach(() => {
  recibidos.clear();
  errores.mockReset();
  salida.mockReset();
});
afterEach(() => {
  // Ni el correo de quien paga ni el secreto salen en los registros.
  const lineas = JSON.stringify([...errores.mock.calls, ...salida.mock.calls]);
  expect(lineas).not.toMatch(/ana@hotel|test_events_/);
});

describe('POST /eventos', () => {
  it('guarda el evento tal como llegó y responde 200; repetido, también', async () => {
    const crudo = eventoDeWompi();
    const r = await enviar(crudo);
    expect([r.status, await r.json()]).toEqual([200, { resultado: 'recibido' }]);
    expect(await (await enviar(crudo)).json()).toEqual({ resultado: 'repetido' });
    expect([...recibidos.values()]).toEqual([{ transaccionId: TX, crudo }]);
  });

  it.each([
    ['otro secreto', eventoDeWompi({ secreto: 'test_events_otro' })],
    ['un checksum inventado', eventoDeWompi({ checksum: '0'.repeat(64) })],
    ['un estado cambiado', eventoDeWompi().replace('APPROVED', 'DECLINED')],
    ['un monto cambiado', eventoDeWompi().replace('4490000', '1')],
    ['basura', '{"event":'],
  ])('con %s responde 401 y no guarda nada', async (_, cuerpo) => {
    const r = await enviar(cuerpo);
    expect(r.status).toBe(401);
    expect(recibidos.size).toBe(0);
  });

  it('un evento de otra cosa, bien firmado, se acepta y se ignora', async () => {
    const r = await enviar(eventoDeWompi({ event: 'nequi_token.updated' }));
    expect([r.status, await r.json()]).toEqual([200, { resultado: 'ignorado' }]);
    expect(recibidos.size).toBe(0);
  });

  it('si Wompi deja de firmar la transacción, responde 422 y queda un error', async () => {
    const r = await enviar(eventoDeWompi({ properties: ['transaction.status'] }));
    expect(r.status).toBe(422);
    expect(errores).toHaveBeenCalledOnce();
  });

  it('correr el límite entre dos valores firmados no ocupa el buzón del auténtico', async () => {
    const corrido = eventoDeWompi()
      .replace(`"${TX}"`, `"${TX.slice(0, -1)}"`)
      .replace('"APPROVED"', `"${TX.slice(-1)}APPROVED"`);
    await enviar(corrido);
    expect(await (await enviar(eventoDeWompi())).json()).toEqual({ resultado: 'recibido' });
  });

  it.each([undefined, 'prod_events_0123456789abcdefghij'])(
    'sin el secreto de prueba responde 503 para que Wompi insista',
    async (secreto) => {
      const env = { BUZONES: entorno.BUZONES, ...(secreto && { WOMPI_SECRETO_EVENTOS: secreto }) };
      expect((await enviar(eventoDeWompi(), env)).status).toBe(503);
      expect(errores).toHaveBeenCalledOnce();
    },
  );

  it('/salud responde y un cuerpo enorme no', async () => {
    expect((await crearApp().request('/salud', {}, entorno)).status).toBe(200);
    expect((await enviar('x'.repeat(70_000))).status).toBe(413);
  });
});

describe('el buzón con el núcleo', () => {
  const almacen = () => {
    let valor: EventoGuardado | undefined;
    const setAlarm = vi.fn(() => Promise.resolve());
    const deleteAll = vi.fn(() => Promise.resolve(void (valor = undefined)));
    const get = () => Promise.resolve(valor);
    const put = (_: string, v: EventoGuardado) => Promise.resolve(void (valor = v));
    return {
      setAlarm,
      deleteAll,
      guardado: () => valor,
      almacen: { get, put, setAlarm, deleteAll } as unknown as Parameters<typeof crearEntrega>[0],
    };
  };
  const EVENTO = { transaccionId: TX, crudo: '{}' };

  it.each([
    [200, { resultado: 'atendido' }, 'atendido'],
    [200, { resultado: 'desconocido' }, 'desconocido'],
    [200, { resultado: 'otra cosa' }, 'sin-respuesta'],
    [200, null, 'sin-respuesta'],
    [503, { estado: 503 }, 'sin-respuesta'],
    [401, { estado: 401 }, 'sin-respuesta'],
  ])('si el núcleo responde %s %j queda como %s', async (status, cuerpo, esperado) => {
    const pedir = vi.fn<typeof fetch>(() => Promise.resolve(Response.json(cuerpo, { status })));
    const a = almacen();
    const entrega = crearEntrega(a.almacen, entorno, pedir);
    await entrega.recibir(EVENTO);
    await entrega.despertar();
    expect(a.guardado()?.intentos).toMatchObject([{ respuesta: esperado }]);
    const [url, opciones] = pedir.mock.calls[0] ?? [];
    expect(url).toEqual(new URL('https://api.gesthor.test/api/v1/borde/wompi/transacciones'));
    expect(opciones?.body).toBe(JSON.stringify({ transaccionId: TX }));
  });

  it('sin red o sin llave del núcleo espera guardado', async () => {
    const caido = () => Promise.reject(new Error('sin red'));
    for (const env of [entorno, { ...entorno, SECRETO_NUCLEO: 'corto' }]) {
      const a = almacen();
      const entrega = crearEntrega(a.almacen, env, caido);
      await entrega.recibir(EVENTO);
      await entrega.despertar();
      expect(a.guardado()?.intentos).toMatchObject([{ respuesta: 'sin-respuesta' }]);
    }
  });

  it('pasados 30 días se borra todo', async () => {
    const a = almacen();
    const entrega = crearEntrega(a.almacen, entorno, vi.fn<typeof fetch>());
    await entrega.recibir(EVENTO);
    vi.useFakeTimers({ now: Date.now() + 31 * 86_400_000 });
    await entrega.despertar();
    vi.useRealTimers();
    expect(a.deleteAll).toHaveBeenCalledOnce();
  });
});
