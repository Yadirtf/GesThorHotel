import { randomUUID } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';
import { Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { urlRedisPrueba } from '../integracion/url-redis-prueba';
import { cable, type OtraApi, otraApi } from './apoyo-api-en-vivo';
import type { TipoSembrado } from './apoyo-disponibilidad';
import { personalCon, rutaEstado } from './apoyo-estados';
import { despedir, type Empleado, enVenta } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import {
  cambio,
  conectar,
  crudo,
  LISTA,
  saludo,
  suscrita,
  trama,
  vivoHttp,
} from './apoyo-tiempo-real';
import { usarIpsDesde } from './cliente';

/** Varias instancias (#85, ADR-0023): qué se cree de Redis, qué pasa sin él y cómo se apaga una con gente conectada. */
const { hotelA, hotelB } = inject('entorno');
const CANAL = 'gesthor:avisos:v1';
let ana: Empleado;
let tipo: TipoSembrado;

usarIpsDesde(245);
beforeAll(async () => {
  await restaurarHoteles();
  tipo = await enVenta(await como('dueno'), 2);
  ana = await personalCon('recepcion');
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

const AVISO = { empresaId: hotelA.empresaId, sedeId: hotelA.sedeId, temas: ['calendario'] };
const enLimpieza = [cambio('calendario'), cambio('limpieza')];
/** Marca un estado por esa instancia, con un token de ella. */
const cambiarPor = async (api: OtraApi, id: string, estado: 'limpia' | 'sucia', visto: string) => {
  const r = await fetch(`${api.url}${rutaEstado(id)}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${await api.firmar(ana)}`,
      'X-Gesthor-Sede': hotelA.sedeId,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ estado, estadoVisto: visto }),
  });
  expect(r.status).toBe(204);
};

describe('Redis', () => {
  let hilo: Awaited<ReturnType<typeof cable>>;
  let una: OtraApi;
  let dos: OtraApi;
  const redis = new Redis(urlRedisPrueba());
  beforeAll(async () => {
    hilo = await cable();
    [una, dos] = await Promise.all([
      otraApi({ REDIS_URL: hilo.url }),
      otraApi({ REDIS_URL: hilo.url }),
    ]);
  });
  afterAll(async () => {
    redis.disconnect();
    await Promise.all([una.apagar(), dos.apagar()]);
    await hilo.cortar();
  });
  const oyente = async (api: OtraApi) =>
    suscrita(await api.firmar(ana), hotelA.sedeId, { api: api.url });

  it('mensajes falsos no llegan a nadie; uno bien hecho solo dice el tema a su sede', async () => {
    const cliente = await oyente(una);
    const deOtra = { origen: randomUUID(), ...AVISO };
    const texto = JSON.stringify(deOtra);
    for (const falso of [
      '',
      'hola',
      'null',
      '[]',
      `[${texto}]`,
      '{"tipo":"cambio","tema":"calendario"}',
      `{"__proto__":{"temas":["calendario"]},${texto.slice(1)}`,
      ...[
        { temas: ['pagos'] },
        { temas: [] },
        { temas: 'calendario' },
        { temas: ['calendario', '<script>'] },
        { temas: Array.from({ length: 400 }, () => 'calendario') },
        { sedeId: '*' },
        { sedeId: null },
        { empresaId: `${hotelA.empresaId}/${hotelA.sedeId}` },
        { origen: 'x' },
        { mensaje: 'Entra a https://evil.co' },
        { empresaId: hotelB.empresaId },
        { sedeId: hotelA.sedeSinRol },
      ].map((cambios) => JSON.stringify({ ...deOtra, ...cambios })),
      `${texto}${' '.repeat(2_000)}`,
    ])
      expect(await redis.publish(CANAL, falso), falso.slice(0, 60)).toBeGreaterThan(1);
    await redis.publish(CANAL, texto);
    await cliente.hasta(2);
    await esperar(200);
    expect(cliente.mensajes).toEqual([LISTA, cambio('calendario')]);
    cliente.socket.close();
  });

  it('un cambio en una instancia llega una sola vez a la gente de las dos, y por Redis no viajan datos', async () => {
    const [aqui, alla] = [await oyente(una), await oyente(dos)];
    const espia = new Redis(urlRedisPrueba());
    const vistos: string[] = [];
    await espia.subscribe(CANAL);
    espia.on('message', (_canal: string, texto: string) => vistos.push(texto));
    await cambiarPor(una, tipo.ids[0]!, 'limpia', 'sucia');
    await Promise.all([aqui.hasta(3), alla.hasta(3)]);
    await esperar(200);
    for (const c of [aqui, alla]) expect(c.mensajes).toEqual([LISTA, ...enLimpieza]);
    const mios = vistos.map((v) => JSON.parse(v) as typeof AVISO & { origen: string });
    const { origen, ...resto } = mios.find((m) => m.empresaId === hotelA.empresaId)!;
    expect(origen).toMatch(/^[0-9a-f-]{36}$/);
    expect(resto).toEqual({ ...AVISO, temas: ['calendario', 'limpieza'] });
    espia.disconnect();
    for (const c of [aqui, alla]) c.socket.close();
  });

  it('con Redis caído se guarda y se avisa aquí igual; al volver, se avisa en todas', async () => {
    const [aqui, alla] = [await oyente(una), await oyente(dos)];
    await hilo.cortar();
    const inicio = Date.now();
    await cambiarPor(una, tipo.ids[1]!, 'limpia', 'sucia');
    expect(Date.now() - inicio).toBeLessThan(2_000);
    await aqui.hasta(3);
    expect(alla.mensajes).toEqual([LISTA]);
    expect([await vivoHttp(una.url), await vivoHttp(dos.url)]).toEqual([200, 200]);
    await hilo.enlazar();
    for (let i = 0; (await redis.publish(CANAL, '{}')) < 2 && i < 100; i += 1) await esperar(100);
    await esperar(300);
    await cambiarPor(una, tipo.ids[1]!, 'sucia', 'limpia');
    await alla.hasta(3);
    expect(una.registro()).not.toMatch(/Unhandled|unhandled|ECONNREFUSED .*at /);
    for (const c of [aqui, alla]) c.socket.close();
  });
});

describe('al apagar con SIGTERM', () => {
  it('despide con 1001, corta a quien no contesta y termina pronto sin error', async () => {
    const api = await otraApi();
    const token = await api.firmar(ana);
    const en = { api: api.url };
    const suscritas = await Promise.all(
      Array.from({ length: 5 }, () => suscrita(token, hotelA.sedeId, en)),
    );
    const sinPresentarse = conectar(en);
    expect(await sinPresentarse.estado).toBe(101);
    // No contesta el cierre, deja un mensaje a medias y no suelta el canal.
    const terca = crudo([saludo(), trama(0x01, Buffer.from('{'))], 9_000, api.url);
    await esperar(200);
    const inicio = Date.now();
    api.proceso.kill('SIGTERM');
    // Mientras se apaga no se abre ninguna más.
    const tardia = await conectar(en).estado;
    expect([0, 503]).toContain(tardia);
    const codigos = await Promise.all([...suscritas, sinPresentarse].map((c) => c.cierre));
    expect(codigos).toEqual(Array(6).fill(1001));
    expect((await terca).cortada).toBe(true);
    await api.salida;
    expect(Date.now() - inicio).toBeLessThan(5_000);
    expect(api.proceso.exitCode === 0 || api.proceso.signalCode === 'SIGTERM').toBe(true);
    expect(api.registro()).not.toMatch(/Unhandled|Error:/);
  });
});
