import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { FUGA_CLIENTES, HOTELES, lista, type Operadora, sinFugaClientes } from './apoyo-clientes';
import { estados } from './apoyo-habitaciones';
import { enviar, operador, quitarOperadores } from './apoyo-oferta';
import { restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Lo que la operadora puede torcer al pedir la lista (#112). */
const { hotelA, hotelB } = inject('entorno');
let ops: Operadora[];
let turno = 0;
const token = (): string => ops[(turno += 1) % ops.length]!.token;

usarIpsDesde(57_300);
beforeAll(async () => {
  await restaurarHoteles();
  await quitarOperadores();
  ops = [await operador(hotelA), await operador(hotelB)];
});
afterAll(quitarOperadores);

describe('el cursor', () => {
  it('a medias, repetido, con inyección, unicode, listas u objetos: 400', async () => {
    const id = hotelB.empresaId;
    for (const consulta of [
      '?cursor=',
      '?cursor=1',
      '?cursor=null',
      '?cursor=%00',
      `?cursor=${id.slice(0, -1)}`,
      `?cursor=${id}%00`,
      `?cursor=%20${id}`,
      `?cursor=%7B${id}%7D`,
      `?cursor=${id.replaceAll('-', '')}`,
      `?cursor=${id}'%20OR%20'1'='1`,
      `?cursor=${id}');%20DROP%20TABLE%20empresas;--`,
      `?cursor=${encodeURIComponent(id.replace(/\d/, '１'))}`,
      `?cursor=${encodeURIComponent(`${id}\u200b`)}`,
      '?cursor=%FF%FE',
      `?cursor=${id}&cursor=${id}`,
      `?cursor[]=${id}`,
      `?cursor[$ne]=${id}`,
      `?cursor=${'a'.repeat(4_000)}`,
    ]) {
      const r = await lista(token(), consulta);
      sinFugaClientes(r, 400, consulta.slice(0, 80));
      expect(r.texto, consulta.slice(0, 80)).not.toContain(id);
      expect(r.texto.length).toBeLessThan(1_000);
    }
  });

  it('inventado, o el id de una sede o de una cuenta: página vacía, sin decir qué es', async () => {
    const vistas = new Set<string>();
    for (const id of [
      randomUUID(),
      '00000000-0000-0000-0000-000000000000',
      hotelB.sedeId,
      hotelB.miembroId,
      ops[0]!.cuentaId,
    ]) {
      const r = await lista(token(), `?cursor=${id}`);
      sinFugaClientes(r, 200, id);
      vistas.add(r.texto);
    }
    expect([...vistas]).toEqual(['{"clientes":[],"siguiente":null}']);
  });

  it('el mismo cursor, repetido o en mayúsculas, da la misma página', async () => {
    const una = await lista(token(), `?cursor=${hotelB.empresaId}`);
    const otra = await lista(token(), `?cursor=${hotelB.empresaId.toUpperCase()}`);
    sinFugaClientes(una, 200, 'cursor');
    expect(otra.texto).toBe(una.texto);
    expect(una.texto).not.toContain(hotelB.empresaId);
  });
});

it('parámetros de más: 400 y no amplían la página', async () => {
  for (const consulta of [
    '?cuantos=500',
    '?limite=1',
    '?nit=899999068',
    `?empresaId=${hotelA.empresaId}`,
    '?DespuesDe=x',
    '?constructor=1',
    '?orden=nit',
  ])
    sinFugaClientes(await lista(token(), consulta), 400, consulta);
});

it('ningún otro método ni una dirección torcida escriben o abren un hotel', async () => {
  for (const [metodo, ruta] of [
    ['POST', HOTELES],
    ['PUT', HOTELES],
    ['PATCH', HOTELES],
    ['DELETE', HOTELES],
    ['POST', `${HOTELES}/${hotelB.empresaId}`],
    ['DELETE', `${HOTELES}/${hotelB.empresaId}`],
    ['GET', `${HOTELES}/..%2f..%2fempresas`],
  ] as const)
    expect((await enviar(token(), metodo, ruta)).estado, `${metodo} ${ruta}`).toBe(404);
});

it('no más de 30 por minuto por cuenta, aunque cambie de red y de sesión', async () => {
  const [una, otra] = [
    await operador(hotelB.administrador),
    await operador(hotelB.administrador),
  ] as const;
  const cursor = `?cursor=${randomUUID()}`;
  const rs = await Promise.all(
    Array.from({ length: 40 }, (_, i) => lista((i % 2 ? una : otra).token, cursor)),
  );
  const { 200: pasan = 0, 429: frenadas = 0 } = estados(rs);
  expect(pasan + frenadas).toBe(40);
  // Otro archivo pudo gastar parte del cupo de esa cuenta en el mismo minuto: nunca pasan más de 30.
  expect(pasan).toBeGreaterThan(0);
  expect(pasan).toBeLessThanOrEqual(30);
  const frenada = rs.find((r) => r.estado === 429)!;
  expect(Number(frenada.cabeceras['retry-after'])).toBeGreaterThan(0);
  expect(frenada.texto).not.toMatch(FUGA_CLIENTES);
});
