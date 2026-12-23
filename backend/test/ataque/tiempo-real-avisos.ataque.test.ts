import { randomUUID } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { cancelar, cuerpo, limpiar, mover, niega } from './apoyo-cambios';
import type { TipoSembrado } from './apoyo-disponibilidad';
import { dejar, guardado, marcar, personalCon, sinRastro } from './apoyo-estados';
import { consultar } from './apoyo-habitaciones';
import {
  choque,
  conToken,
  despedir,
  type Empleado,
  enVenta,
  pedido,
  reservar,
  vendida,
} from './apoyo-reservas';
import { como, SEDES, tokenDe } from './apoyo-sedes';
import { cambio, type Cliente, suscrita } from './apoyo-tiempo-real';
import { usarIpsDesde } from './cliente';

/** Qué se avisa, cuándo y a quién (#85, ADR-0023): solo tras guardar, solo a su sede y su rol, y nunca un dato. */
const { hotelA, hotelB } = inject('entorno');
const CALENDARIO = cambio('calendario');
const LIMPIEZA = cambio('limpieza');
let tipo: TipoSembrado;
let tipoB: TipoSembrado;
let ana: Empleado;
let anaB: Empleado;
const oyentes: Record<string, Cliente> = {};

usarIpsDesde(220);
beforeAll(async () => {
  await limpiar();
  tipo = await enVenta(await como('dueno'), 4);
  tipoB = await enVenta(await como('dueno', 'hotelB'), 2);
  ana = await personalCon('recepcion');
  anaB = await personalCon('recepcion', 'hotelB');
  const abrir = async (nombre: string, token: string, sede: string) =>
    (oyentes[nombre] = await suscrita(token, sede));
  await abrir('recepcion', ana.token, hotelA.sedeId);
  await abrir('dueno', await tokenDe('dueno'), hotelA.sedeId);
  await abrir('llaves', (await personalCon('ama-de-llaves')).token, hotelA.sedeId);
  await abrir('mantenimiento', (await personalCon('mantenimiento')).token, hotelA.sedeId);
  await abrir('playa', await tokenDe('dueno'), hotelA.sedeSinRol);
  await abrir('hotelB', anaB.token, hotelB.sedeId);
});
afterAll(async () => {
  for (const { socket } of Object.values(oyentes)) socket.close();
  await limpiar();
  await despedir();
});
beforeEach(() => {
  for (const { mensajes } of Object.values(oyentes)) mensajes.length = 0;
});

/** Lo que oyó cada quien después de `trabajo`, con un margen para lo que no debería llegar. */
async function oido(trabajo: () => Promise<unknown>): Promise<Record<string, unknown[]>> {
  await trabajo();
  await esperar(250);
  return Object.fromEntries(Object.entries(oyentes).map(([n, c]) => [n, [...c.mensajes]]));
}
const nadie = { recepcion: [], dueno: [], llaves: [], mantenimiento: [], playa: [], hotelB: [] };
const soloVentas = { ...nadie, recepcion: [CALENDARIO], dueno: [CALENDARIO] };
const todosEnA = {
  recepcion: [CALENDARIO, LIMPIEZA],
  dueno: [CALENDARIO, LIMPIEZA],
  llaves: [LIMPIEZA],
  mantenimiento: [LIMPIEZA],
  playa: [],
  hotelB: [],
};

describe('a quién', () => {
  it('una venta avisa del calendario solo a quien vende en esa sede, sin decir nada más', async () => {
    expect(await oido(() => vendida(ana.llamar, tipo.tipoId))).toEqual(soloVentas);
  });

  it('un estado avisa a los dos tableros, cada rol lo suyo', async () => {
    expect(await oido(() => dejar(ana.llamar, tipo.ids[3]!, 'limpia'))).toEqual(todosEnA);
  });

  it('lo del hotel B solo se oye en B', async () => {
    expect(await oido(() => vendida(anaB.llamar, tipoB.tipoId))).toEqual({
      ...nadie,
      hotelB: [CALENDARIO],
    });
  });

  it('una sede de B con el mismo id que la de A no se cruza', async () => {
    const llamar = await como('dueno', 'hotelB');
    const sede = { sedeId: hotelA.sedeId, nombre: 'Gemela', municipioCodigo: '05001' };
    const creada = await llamar('POST', SEDES, sede);
    expect(creada.estado, creada.texto).toBe(201);
    const token = await tokenDe('dueno', 'hotelB');
    const gemela = await suscrita(token, hotelA.sedeId);
    const enGemela = conToken(token, hotelA.sedeId);
    const enA = await oido(async () => {
      const t = await enVenta(enGemela, 1);
      await vendida(enGemela, t.tipoId);
    });
    expect(enA).toEqual(nadie);
    // Los dos primeros son de crear su inventario; ninguno es de A.
    const propios = gemela.mensajes.length;
    expect(propios).toBeGreaterThan(1);
    expect(await oido(() => dejar(ana.llamar, tipo.ids[3]!, 'sucia', 'limpia'))).toEqual(todosEnA);
    expect(gemela.mensajes).toHaveLength(propios);
    gemela.socket.close();
  });

  it('la sede en mayúsculas al guardar no pierde el aviso', async () => {
    const gritada = conToken(ana.token, hotelA.sedeId.toUpperCase());
    expect(await oido(() => dejar(gritada, tipo.ids[3]!, 'limpia'))).toEqual(todosEnA);
  });
});

describe('cuándo', () => {
  it('lo que se rechaza no avisa: 400, 403, 404 y 409', async () => {
    const { p } = await vendida(ana.llamar, tipo.tipoId);
    const { p: ocupa } = await vendida(ana.llamar, tipo.tipoId);
    const [{ habitacion } = { habitacion: '' }] = await consultar<{ habitacion: string }>(
      'SELECT habitacion_id AS habitacion FROM estadias WHERE reserva_id = $1',
      [ocupa.reservaId],
    );
    await esperar(250);
    for (const { mensajes } of Object.values(oyentes)) mensajes.length = 0;
    const silencio = await oido(async () => {
      const cara = pedido(tipo.tipoId, { totalVisto: '1.00' });
      choque(await reservar(ana.llamar, cara), 'reserva.precio_cambio');
      expect((await reservar(ana.llamar, { reservaId: p.reservaId })).estado).toBe(400);
      expect((await reservar(anaB.llamar, pedido(tipo.tipoId))).estado).toBeGreaterThan(399);
      expect((await mover(ana.llamar, p.reservaId, cuerpo(habitacion))).estado).toBe(409);
      const vieja = cuerpo(tipo.ids[2]!, [10, 12], { versionVista: 99 });
      expect((await mover(ana.llamar, p.reservaId, vieja)).estado).toBe(409);
      expect((await cancelar(ana.llamar, p.reservaId, '99.00')).estado).toBe(409);
      expect((await cancelar(ana.llamar, randomUUID())).estado).toBe(404);
      expect((await cancelar(anaB.llamar, p.reservaId)).estado).toBe(404);
      sinRastro(await marcar(ana.llamar, tipo.ids[0]!, 'inspeccionada'), 403, 'sin permiso');
      niega(
        await marcar(ana.llamar, tipo.ids[0]!, 'limpia', 'inspeccionada'),
        'habitacion.estado_cambio',
      );
      const desde = conToken(await tokenDe('dueno', 'hotelB'), hotelB.sedeId);
      sinRastro(await marcar(desde, tipo.ids[0]!, 'limpia'), 404, 'de otro hotel');
    });
    expect(silencio).toEqual(nadie);
  });

  it('leer y repetir lo que ya está no avisa', async () => {
    const { p } = await vendida(ana.llamar, tipo.tipoId);
    await esperar(250);
    for (const { mensajes } of Object.values(oyentes)) mensajes.length = 0;
    const silencio = await oido(async () => {
      expect((await ana.llamar('GET', '/api/v1/calendario?desde=x')).estado).toBe(400);
      expect((await ana.llamar('GET', '/api/v1/habitaciones/estados')).estado).toBe(200);
      const r = await reservar(ana.llamar, p);
      expect([200, 201]).toContain(r.estado);
    });
    expect(silencio).toEqual(nadie);
  });

  it('al llegar el aviso, lo nuevo ya se puede leer', async () => {
    const id = tipo.ids[2]!;
    const vistos: unknown[] = [];
    oyentes.llaves!.socket.once('message', () => {
      vistos.push(guardado(id));
    });
    await dejar(ana.llamar, id, 'limpia');
    await oyentes.llaves!.hasta(1);
    expect(await Promise.all(vistos)).toEqual(['limpia']);
  });

  it('diez que cambian lo mismo a la vez: un aviso por cada cambio guardado, no por intento', async () => {
    const id = tipo.ids[1]!;
    const estados = await oido(async () => {
      const rs = await Promise.all(
        Array.from({ length: 10 }, (_, i) =>
          marcar(ana.llamar, id, i % 2 ? 'limpia' : 'fuera-de-servicio'),
        ),
      );
      expect(new Set(rs.map((r) => r.estado)).size).toBeGreaterThan(1);
    });
    const [{ n } = { n: 0 }] = await consultar<{ n: number }>(
      `SELECT count(*)::int AS n FROM plataforma.outbox
        WHERE tipo = 'habitaciones.estado-cambiado' AND carga->>'habitacionId' = $1`,
      [id],
    );
    expect(estados.llaves).toHaveLength(n);
  });
});

it('nada de lo anterior tumbó una conexión', () => {
  for (const [quien, { socket }] of Object.entries(oyentes))
    expect(socket.readyState, quien).toBe(socket.OPEN);
});
