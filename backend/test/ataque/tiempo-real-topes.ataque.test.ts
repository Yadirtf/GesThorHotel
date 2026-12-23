import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { masSesiones, type OtraApi, otraApi } from './apoyo-api-en-vivo';
import { sedeExtra } from './apoyo-hotel-nuevo';
import { consultar } from './apoyo-habitaciones';
import { despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import { restaurarHoteles } from './apoyo-sedes';
import {
  alDecir,
  type Cliente,
  conectar,
  type Destino,
  redNueva,
  suscrita,
  vivoHttp,
} from './apoyo-tiempo-real';
import { usarIpsDesde } from './cliente';

/** Los topes de los cambios en vivo (#85), en una API propia: quien abusa no puede dejar sin avisos a otro hotel. */
const { hotelA, hotelB, origen } = inject('entorno');
let ana: Empleado;
let bea: Empleado;
let api: OtraApi;
let abiertas: Cliente[] = [];

usarIpsDesde(235);
beforeAll(async () => {
  await restaurarHoteles();
  [ana] = (await recepcionistas(1)) as [Empleado];
  [bea] = (await recepcionistas(1, 'hotelB')) as [Empleado];
  api = await otraApi();
});
afterAll(async () => {
  await api.apagar();
  await despedir();
  await restaurarHoteles();
});

const soltar = async (): Promise<void> => {
  for (const { socket } of abiertas) socket.terminate();
  await Promise.all(abiertas.map((c) => c.cierre));
  abiertas = [];
};
/** Abre sin presentarse y dice con qué estado respondió. */
const tocar = async (destino: Destino): Promise<number> => {
  const cliente = conectar({ api: api.url, ...destino });
  abiertas.push(cliente);
  return cliente.estado;
};
const vecinaEntra = async (): Promise<unknown> =>
  alDecir({ token: await api.firmar(bea), sedeId: hotelB.sedeId }, { api: api.url });
const veces = (n: number) => Array.from({ length: n }, (_, i) => i);
const cuenta = (estados: readonly unknown[]) =>
  Object.fromEntries(
    [...new Set(estados)].map((e) => [String(e), estados.filter((x) => x === e).length]),
  );

describe('por sesión y por sede', () => {
  it('30 a la vez con el mismo token: 5 entran y las demás 4429', async () => {
    const token = await api.firmar(ana);
    const clientes = veces(30).map(() => conectar({ api: api.url }));
    abiertas.push(...clientes);
    await Promise.all(clientes.map((c) => c.decir({ token, sedeId: hotelA.sedeId })));
    const fin = await Promise.all(
      clientes.map((c) => Promise.race([c.hasta(1).then(() => 'lista'), c.cierre])),
    );
    expect(cuenta(fin)).toEqual({ lista: 5, 4429: 25 });
    await soltar();
    expect(await alDecir({ token, sedeId: hotelA.sedeId }, { api: api.url })).toBe('lista');
  });

  it('50 por sede: al llenarla, la otra sede y el otro hotel siguen entrando', async () => {
    const en = { api: api.url };
    for (const sid of await masSesiones(ana, 10)) {
      const token = await api.firmar(ana, sid);
      const cinco = veces(5).map(() => suscrita(token, hotelA.sedeId, en));
      abiertas.push(...(await Promise.all(cinco)));
    }
    const mia = { token: await api.firmar(ana), sedeId: hotelA.sedeId };
    expect(await alDecir(mia, en)).toBe(4429);
    expect(await vecinaEntra()).toBe('lista');
    await soltar();
    expect(await alDecir(mia, en)).toBe('lista');
  });
});

describe('por red', () => {
  it('sin presentarse, 20 a la vez; X-Forwarded-For no da otro cupo y otra red no lo nota', async () => {
    const desde = redNueva();
    const estados = await Promise.all(
      veces(40).map((i) =>
        tocar({
          desde,
          cabeceras: {
            Origin: origen,
            'X-Forwarded-For': `10.0.0.${i}, 200.1.1.${i}`,
            Forwarded: `for=200.1.1.${i}`,
            'CF-Connecting-IP': `200.1.1.${i}`,
            'X-Real-IP': `200.1.1.${i}`,
          },
        }),
      ),
    );
    expect(cuenta(estados)).toEqual({ 101: 20, 429: 20 });
    expect(await vecinaEntra()).toBe('lista');
    await soltar();
  });

  it('abrir y cerrar sin parar: 60 por minuto, y el HTTP de esa red no se bloquea', async () => {
    const desde = redNueva();
    const estados: number[] = [];
    for (let i = 0; i < 70; i += 1) {
      estados.push(await tocar({ desde }));
      await soltar();
    }
    expect(cuenta(estados)).toEqual({ 101: 60, 429: 10 });
    expect(await vivoHttp(api.url)).toBe(200);
  });

  it('detrás de Render cuenta la IP que vio Cloudflare, no la que escriba el atacante', async () => {
    const render = await otraApi({ PROXY_DELANTE: 'render' });
    try {
      const cliente = (inventada: string, real: string) =>
        conectar({
          api: render.url,
          desde: '127.0.0.1',
          cabeceras: {
            Origin: origen,
            'X-Forwarded-For': `${inventada}, ${real}, 172.68.1.1, 10.1.2.3`,
          },
        });
      // La misma /64 cuenta como una sola red.
      const suyas = veces(30).map((i) => cliente(`9.9.9.${i}`, `2800:abcd:1:2::${i + 1}`));
      expect(cuenta(await Promise.all(suyas.map((c) => c.estado)))).toEqual({ 101: 20, 429: 10 });
      const otra = cliente('9.9.9.9', '200.10.20.30');
      expect(await otra.estado).toBe(101);
      for (const { socket } of [...suyas, otra]) socket.terminate();
    } finally {
      await render.apagar();
    }
  });
});

describe('la instancia entera', () => {
  it('bajo una ráfaga de aperturas el HTTP sigue respondiendo rápido', async () => {
    const redes = veces(12).map(redNueva);
    const rafaga = Promise.all(veces(600).map((i) => tocar({ desde: redes[i % 12]! })));
    const tardo: number[] = [];
    for (let i = 0; i < 20; i += 1) {
      const inicio = Date.now();
      expect(await vivoHttp(api.url)).toBe(200);
      tardo.push(Date.now() - inicio);
    }
    // Con la espera llena salen las más antiguas, algunas antes de abrir. Nunca un error del servidor.
    for (const estado of await rafaga) expect([101, 429, 0]).toContain(estado);
    expect(Math.max(...tardo)).toBeLessThan(2_000);
    await soltar();
    expect(await vecinaEntra()).toBe('lista');
  });

  it('25 redes sin sesión no pueden dejar a los hoteles sin avisos', async () => {
    const redes = veces(25).map(redNueva);
    await Promise.all(veces(500).map((i) => tocar({ desde: redes[i % 25]! })));
    const vecina = await vecinaEntra();
    await soltar();
    expect(vecina).toBe('lista');
  });

  it('un solo hotel con diez sedes no puede dejar a los demás sin avisos', async () => {
    const sedes = await Promise.all(veces(10).map(() => sedeExtra(hotelA.empresaId)));
    await consultar(
      `INSERT INTO roles_sede (empresa_id, miembro_id, sede_id, rol)
       SELECT $1, $2, s, 'recepcion' FROM unnest($3::uuid[]) s`,
      [hotelA.empresaId, ana.miembroId, sedes],
    );
    for (const [i, sid] of (await masSesiones(ana, 100)).entries()) {
      const token = await api.firmar(ana, sid);
      const pedida = { token, sedeId: sedes[i % 10]! };
      const cinco = veces(5).map(() => conectar({ api: api.url }));
      abiertas.push(...cinco);
      await Promise.all(cinco.map((c) => c.decir(pedida)));
      await Promise.all(cinco.map((c) => Promise.race([c.hasta(1), c.cierre])));
    }
    const vecina = await vecinaEntra();
    expect(abiertas.filter((c) => c.mensajes.length > 0)).toHaveLength(150);
    await soltar();
    expect(vecina).toBe('lista');
  });
});
