import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { estados } from './apoyo-habitaciones';
import { quitarOperadores } from './apoyo-oferta';
import {
  bitacora,
  conRegalo,
  consolaDeManana,
  cortes,
  duena,
  type Duena,
  ficha,
  limpiar,
  operadora,
  retirar,
  retiro,
  vaciar,
} from './apoyo-retirar';
import { usarIpsDesde } from './cliente';

/** Retirar a la vez que se retira, se da, se paga o se devuelve (#112), y los topes por cuenta. */
const abiertas = Array.from({ length: 4 }, consolaDeManana);
const [c1, c2, c3, c4] = abiertas as [Manana, Manana, Manana, Manana];
type Manana = ReturnType<typeof consolaDeManana>;
const VUELTAS = 12;
const LEJOS = new Date(Date.now() + 90 * 86_400_000).toISOString();
let ana: Duena;
let beto: Duena;
let victima: Duena;

usarIpsDesde(59_648);
beforeAll(async () => {
  await quitarOperadores();
  [ana, beto, victima] = [await operadora(), await operadora(), await duena()];
});
beforeEach(() => vaciar(victima.hotel));
afterAll(async () => {
  await limpiar();
  await Promise.all(abiertas.map((c) => c.cerrar()));
});

/** Los módulos encendidos según la bitácora: lo dado o pagado que nadie cortó después. */
async function encendidos(): Promise<string[]> {
  const vivos = new Set<string>();
  for (const { modulo, tipo, origen } of await bitacora(victima.hotel))
    if (tipo === 'otorgar') vivos.add(`${modulo} ${origen}`);
    else vivos.delete(`${modulo} ${origen}`);
  return [...vivos].sort();
}

describe('a la vez', () => {
  it('el mismo retiro doce veces por HTTP, entre dos operadoras: todos 200 y un solo corte', async () => {
    const vence = await conRegalo(victima.hotel, ana.cuentaId);
    const pedido = retiro(victima.hotel, vence);
    const rs = await Promise.all(
      Array.from({ length: 12 }, (_, i) => retirar((i % 2 ? ana : beto).token, pedido)),
    );
    expect(estados(rs)).toEqual({ 200: 12 });
    expect(await cortes(victima.hotel)).toHaveLength(1);
    for (const r of rs) expect(r.texto).toContain('"estado":"solo-lectura"');
  });

  it('con otro regalo más largo: o corta los dos, o avisa del cambio; nunca corta sin decirlo', async () => {
    for (let i = 0; i < VUELTAS; i += 1) {
      await vaciar(victima.hotel);
      const vence = await conRegalo(victima.hotel, ana.cuentaId, 5);
      const [dado, retirado] = await Promise.all([
        c1.dar(ana, victima.hotel, ['servicios'], 20),
        c2.retirar(beto, victima.hotel, vence),
      ]);
      expect(dado).toBe('hecho');
      expect(['hecho', 'derecho.cambio_entretanto']).toContain(retirado);
      // Dado antes: no se corta nada. Dado después: el regalo nuevo sigue.
      expect(await encendidos()).toEqual(['servicios regalo']);
      expect(await cortes(victima.hotel)).toHaveLength(retirado === 'hecho' ? 1 : 0);
    }
  });

  it('con un pago: lo pagado queda siempre encendido', async () => {
    for (let i = 0; i < VUELTAS; i += 1) {
      await vaciar(victima.hotel);
      const vence = await conRegalo(victima.hotel, ana.cuentaId, 5);
      const [pagado, retirado] = await Promise.all([
        c1.pagar(victima.hotel, LEJOS, `pago-${randomUUID()}`),
        c2.retirar(beto, victima.hotel, vence),
      ]);
      expect(pagado).toBe('hecho');
      expect(['hecho', 'derecho.pagado']).toContain(retirado);
      expect(await encendidos()).toContain('servicios suscripcion');
    }
  });

  it('con la devolución del pago: cada uno corta lo suyo una vez y no hay bloqueo mutuo', async () => {
    for (let i = 0; i < VUELTAS; i += 1) {
      await vaciar(victima.hotel);
      const ref = `pago-${randomUUID()}`;
      const corto = new Date(Date.now() + 2 * 86_400_000).toISOString();
      expect(await c1.pagar(victima.hotel, corto, ref)).toBe('hecho');
      const vence = await conRegalo(victima.hotel, ana.cuentaId, 5);
      const rs = await Promise.all([
        c1.devolver(victima.hotel, ref),
        c2.retirar(beto, victima.hotel, vence),
        c3.devolver(victima.hotel, ref),
        c4.retirar(ana, victima.hotel, vence),
      ]);
      expect(rs).toEqual(Array(4).fill('hecho'));
      expect((await cortes(victima.hotel)).map((c) => c.origen).sort()).toEqual([
        'regalo',
        'suscripcion',
      ]);
    }
  });

  it('con pagar el que lo necesita: el pago nunca queda sin su dependencia', async () => {
    for (let i = 0; i < VUELTAS; i += 1) {
      await vaciar(victima.hotel);
      const vence = await conRegalo(victima.hotel, ana.cuentaId, 10);
      const corto = new Date(Date.now() + 5 * 86_400_000).toISOString();
      const rs = await Promise.all([
        c1.pagar(victima.hotel, corto, `pago-${randomUUID()}`, ['lavanderia']),
        c2.retirar(beto, victima.hotel, vence),
      ]);
      expect([
        ['hecho', 'derecho.dependiente_activo'],
        ['derecho.dependencia_faltante', 'hecho'],
      ]).toContainEqual(rs);
    }
  });
});

it('topes por cuenta desde muchas redes: 60 fichas por minuto y 20 retiros por hora, por separado', async () => {
  const op = await operadora();
  const vence = await conRegalo(victima.hotel, op.cuentaId);
  const { empresaId } = victima.hotel;
  const fichas = await Promise.all(
    Array.from({ length: 70 }, (_, i) => ficha(op.token, i % 2 ? empresaId : randomUUID())),
  );
  expect(estados(fichas)[429]).toBe(10);
  const retiros = await Promise.all(
    Array.from({ length: 30 }, (_, i) =>
      retirar(op.token, i % 2 ? { nada: 1 } : retiro(victima.hotel, vence)),
    ),
  );
  expect(estados(retiros)[429]).toBe(10);
  for (const r of retiros.filter((x) => x.estado === 429))
    expect(Number(r.cabeceras['retry-after'])).toBeGreaterThan(0);
  expect(await cortes(victima.hotel)).toHaveLength(1);
});
