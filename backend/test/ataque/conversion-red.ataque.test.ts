import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { apiTrasRender } from './apoyo-api-render';
import { contar, PASOS, redNueva, usarRedesDesde, vaciar, veces } from './apoyo-conversion';
import { estados } from './apoyo-habitaciones';

/** Contar tiene 20 por minuto y red (#83): cómo esquivarlo directo y detrás de Render. */
const TOPE = 20;
const INTENTOS = 30;
const DE_SOBRA = { 204: TOPE, 429: INTENTOS - TOPE };

usarRedesDesde(88);
beforeEach(vaciar);
afterAll(vaciar);

describe('sin proxy delante', () => {
  it('en paralelo desde una red pasan 20, y el rechazo dice cuándo volver', async () => {
    const red = redNueva();
    const rs = await Promise.all(Array.from({ length: INTENTOS }, () => contar(undefined, red)));
    expect(estados(rs)).toEqual(DE_SOBRA);
    const frenada = rs.find((r) => r.estado === 429)!;
    expect(Number(frenada.cabeceras['retry-after'])).toBeGreaterThan(0);
    expect(await veces('armador-abierto')).toBeLessThanOrEqual(TOPE);
    // El cupo es de esa red: otra sigue contando.
    expect((await contar()).estado).toBe(204);
  });

  it('cabeceras de IP inventadas, otro paso u otra forma de la ruta no dan cupo nuevo', async () => {
    const red = redNueva();
    const rs = [];
    for (let i = 0; i < INTENTOS; i += 1) {
      const falsa = i % 2 ? `198.51.100.${i}` : `2001:db8:${i}::1`;
      rs.push(
        await contar({ paso: i % 3 ? 'armador-abierto' : 'cuenta-creada' }, red, {
          'X-Forwarded-For': `${falsa}, 127.0.0.1`,
          Forwarded: `for="[${falsa}]"`,
          'CF-Connecting-IP': falsa,
          'True-Client-IP': falsa,
          'X-Real-IP': falsa,
          'User-Agent': `Agente ${i}`,
        }),
      );
    }
    expect(estados(rs)).toEqual(DE_SOBRA);
  });

  it('lo malo también gasta el cupo', async () => {
    const red = redNueva();
    const rs = [];
    for (let i = 0; i < INTENTOS; i += 1) rs.push(await contar({ paso: i }, red));
    expect(estados(rs)).toEqual({ 400: TOPE, 429: INTENTOS - TOPE });
  });
});

describe('detrás de Render, como en producción', () => {
  let api: Awaited<ReturnType<typeof apiTrasRender>>;
  beforeAll(async () => {
    api = await apiTrasRender();
  });
  afterAll(() => api?.apagar());

  /** Lo que ve la API: lo que escribió el cliente, su IP según Cloudflare, Cloudflare y el balanceador. */
  const desdeCliente = async (ip: string, inventado = '') =>
    (
      await fetch(`${api.url}${PASOS}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': `${inventado}${ip}, 104.23.209.70, 10.28.177.12`,
        },
        body: '{"paso":"armador-abierto"}',
      })
    ).status;
  const cuenta = (vistos: number[]) => ({
    204: vistos.filter((e) => e === 204).length,
    429: vistos.filter((e) => e === 429).length,
  });

  it('cambiar de dirección dentro de la misma /64 no da cupo nuevo; otra /64 tiene el suyo', async () => {
    const vistos: number[] = [];
    for (let i = 0; i < INTENTOS; i += 1)
      vistos.push(
        await desdeCliente(i % 2 ? `2001:db8:0:7::${i}` : `2001:0DB8:0000:0007:a:b:c:${i}`),
      );
    expect(cuenta(vistos)).toEqual(DE_SOBRA);
    expect(await desdeCliente('2001:db8:0:8::1')).toBe(204);
  });

  it('la IPv4 escrita como IPv6 comparte cupo con la IPv4', async () => {
    const vistos: number[] = [];
    for (let i = 0; i < INTENTOS; i += 1)
      vistos.push(await desdeCliente(i % 2 ? '203.0.113.7' : '::ffff:203.0.113.7'));
    expect(cuenta(vistos)).toEqual(DE_SOBRA);
  });

  it('lo que el cliente antepone en X-Forwarded-For no da cupo nuevo', async () => {
    const vistos: number[] = [];
    for (let i = 0; i < INTENTOS; i += 1)
      vistos.push(
        await desdeCliente('203.0.113.8', `198.51.100.${i}, 2001:db8:${i}::1, 104.23.209.70, `),
      );
    expect(cuenta(vistos)).toEqual(DE_SOBRA);
  });
});
