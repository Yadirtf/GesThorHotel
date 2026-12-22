import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { estados, FUGA, registroDesde } from './apoyo-habitaciones';
import { codigo, type Llamar } from './apoyo-invitaciones';
import {
  DEFECTO,
  distinta,
  fotoPoliticas,
  FUGA_POLITICAS,
  numerosDe,
  POLITICAS,
  sinFuga,
} from './apoyo-politicas';
import { como, restaurarHoteles, SEDES } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Carreras, reintentos y versiones inventadas de las políticas de la sede (#70). */
const { hotelA, hotelB } = inject('entorno');
const { sedeId: centro, sedeSinRol: playa } = hotelA;
const marca = registroDesde().length;
let llamar: Llamar;

usarIpsDesde(70);
beforeEach(async () => {
  await restaurarHoteles();
  llamar = await como('administrador');
});
afterAll(restaurarHoteles);

const guardar = (cuerpo: unknown, quien = llamar) => quien('PUT', POLITICAS, cuerpo);
const aLaVez = (pedir: (i: number) => Promise<Respuesta>, n = 20) =>
  Promise.all(Array.from({ length: n }, (_, i) => pedir(i)));

describe('políticas: veinte a la vez', () => {
  it('distintas con la misma versión, de dos personas: gana exactamente una, ronda tras ronda', async () => {
    const dueno = await como('dueno');
    const { eventos } = await fotoPoliticas();
    for (const version of [0, 1, 2]) {
      const rs = await aLaVez((i) =>
        guardar(distinta(version * 20 + i, version), i % 2 ? dueno : llamar),
      );
      expect(estados(rs)).toEqual({ 200: 1, 409: 19 });
      for (const r of rs.filter((x) => x.estado === 409)) {
        sinFuga(r, 409, 'perdió');
        expect(codigo(r)).toBe('politicas.version_vieja');
        expect(r.texto).not.toContain('horaEntrada');
      }
      const ganadora = rs.find((r) => r.estado === 200)!;
      expect(ganadora.json?.version).toBe(version + 1);
      expect((await llamar('GET', POLITICAS)).json).toEqual(ganadora.json);
    }
    expect(await numerosDe(centro)).toEqual([1, 2, 3]);
    expect((await fotoPoliticas()).eventos).toBe(eventos + 3);
  });

  it('el mismo cambio repetido: todas 200, una sola versión y un solo evento', async () => {
    const { eventos } = await fotoPoliticas();
    const rs = await aLaVez(() => guardar(distinta(3)));
    expect(estados(rs)).toEqual({ 200: 20 });
    expect(new Set(rs.map((r) => r.texto)).size).toBe(1);
    expect(await numerosDe(centro)).toEqual([1]);
    expect((await fotoPoliticas()).eventos).toBe(eventos + 1);
  });

  it('en dos sedes y otro hotel a la vez: cada una con su número, sin mezclarse', async () => {
    const quienes = [
      llamar,
      await como('dueno', 'hotelA', playa),
      await como('dueno', 'hotelB'),
    ] as const;
    const rs = await aLaVez((i) => guardar(distinta(i), quienes[i % 3]), 30);
    expect(estados(rs)).toEqual({ 200: 3, 409: 27 });
    for (const sede of [centro, playa, hotelB.sedeId]) expect(await numerosDe(sede)).toEqual([1]);
  });

  it('desactivar la sede con cambios en vuelo: sin 500 y después nada se escribe', async () => {
    const dueno = await como('dueno', 'hotelA', playa);
    const enVuelo = aLaVez((i) => guardar(distinta(i)));
    expect((await dueno('POST', `${SEDES}/${centro}/desactivar`)).estado).toBe(204);
    for (const r of await enVuelo) {
      expect([200, 403, 409], r.texto).toContain(r.estado);
      sinFuga(r, r.estado, 'en vuelo');
    }
    const antes = await fotoPoliticas();
    sinFuga(await guardar(distinta(50, 1)), 403, 'después');
    expect(await fotoPoliticas()).toEqual(antes);
  });

  it('una ráfaga de 60: las que no caben, 503 con espera; a lo más una versión y otra sede sigue', async () => {
    const enPlaya = await como('dueno', 'hotelA', playa);
    const rafaga = aLaVez((i) => guardar(distinta(i)), 60);
    sinFuga(await enPlaya('GET', POLITICAS), 200, 'otra sede');
    const rs = await rafaga;
    for (const r of rs) {
      expect([200, 409, 503], r.texto).toContain(r.estado);
      sinFuga(r, r.estado, 'ráfaga');
      if (r.estado === 503) expect(Number(r.cabeceras['retry-after'])).toBeGreaterThan(0);
    }
    expect(estados(rs)[200]).toBe(1);
    expect(await numerosDe(centro)).toEqual([1]);
  });
});

describe('políticas: versiones viejas o inventadas', () => {
  it('ninguna pisa la vigente: 409 y la base igual', async () => {
    for (const v of [0, 1, 2]) sinFuga(await guardar(distinta(v, v)), 200, `versión ${v}`);
    const antes = await fotoPoliticas();
    for (const version of [0, 1, 2, 4, 5, 999, 2_147_483_646]) {
      const r = await guardar(distinta(40, version));
      sinFuga(r, 409, String(version));
      expect(codigo(r)).toBe('politicas.version_vieja');
    }
    // Repetir lo vigente con cualquier versión no escribe nada.
    for (const version of [0, 2, 999]) sinFuga(await guardar(distinta(2, version)), 200, 'igual');
    // Volver a una anterior con su número viejo tampoco la revive.
    sinFuga(await guardar(distinta(0, 1)), 409, 'revivir');
    expect(await fotoPoliticas()).toEqual(antes);
  });

  it('inventar una versión sin que haya ninguna guardada: 409', async () => {
    for (const version of [1, 2, 2_147_483_646]) {
      sinFuga(await guardar(distinta(1, version)), 409, String(version));
    }
    expect((await llamar('GET', POLITICAS)).json).toEqual(DEFECTO);
    expect(await numerosDe(centro)).toEqual([]);
  });
});

describe('políticas: registro', () => {
  it('nada de lo anterior dejó un 500 ni algo interno en el registro', () => {
    const registro = registroDesde(marca);
    expect(registro).not.toMatch(FUGA);
    expect(registro).not.toMatch(FUGA_POLITICAS);
    expect(registro).not.toMatch(/"level":60/);
  });
});
