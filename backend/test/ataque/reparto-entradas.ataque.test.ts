import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { tipoCon } from './apoyo-disponibilidad';
import { FUGA, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import {
  cambio,
  dar,
  espera,
  FUGA_REPARTO,
  HOY,
  inventado,
  persona,
  REPARTO,
  repartir,
  reparto,
  rutaTarea,
  sinRepartir,
} from './apoyo-reparto';
import { conToken, despedir, type Empleado } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Cuerpos torcidos contra el reparto (#89): siempre 400, sin 500, sin pistas y sin guardar nada. */
const { hotelA, hotelB } = inject('entorno');
const marca = registroDesde().length;
let rosa: Empleado;
let llaves: Empleado;
let ids: readonly string[];

usarIpsDesde(212);
beforeAll(async () => {
  await restaurarHoteles();
  ids = (await tipoCon(await como('dueno'), 40)).ids;
  rosa = await persona('camarera');
  llaves = await persona('ama-de-llaves');
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

/** Otra cuenta cada vez que haga falta: guardar admite 30 por minuto. */
const nueva = async (): Promise<Llamar> => (await persona('ama-de-llaves')).llamar;
const muchos = (n: number) => Array.from({ length: n }, () => cambio(inventado(), rosa.miembroId));

describe('la lista de cambios', () => {
  it('501 no; 500 inventadas se rechazan sin 500, y cuarenta reales se guardan de una vez', async () => {
    const l = await nueva();
    await sinRepartir(async () => {
      espera(await repartir(l, muchos(501)), 400);
      espera(await repartir(l, muchos(20_000)), 400 + 13, undefined, 'enorme');
      espera(await repartir(l, muchos(500)), 409, 'limpieza.habitacion_no_disponible');
      const conBuenas = [...ids.map((i) => cambio(i, rosa.miembroId)), ...muchos(460)];
      espera(await repartir(l, conBuenas), 409, 'limpieza.habitacion_no_disponible');
    });
    espera(
      await repartir(
        l,
        ids.map((i) => cambio(i, rosa.miembroId)),
      ),
      204,
    );
    const guardado = await reparto(l);
    expect(ids.every((i) => guardado[i]?.asignadaA === rosa.miembroId)).toBe(true);
  });

  it('la misma habitación dos veces no pasa, ni con mayúsculas', async () => {
    const l = await nueva();
    const id = ids[0]!;
    await sinRepartir(async () => {
      for (const otra of [id, id.toUpperCase(), id.replace(/[a-f]/, (c) => c.toUpperCase())])
        espera(
          await repartir(l, [
            cambio(id, null, rosa.miembroId),
            cambio(otra, llaves.miembroId, null),
          ]),
          400,
          undefined,
          otra,
        );
    });
  });

  it('en mayúsculas vale como la misma: no parece otra persona ni duplica filas', async () => {
    const l = await nueva();
    const M = rosa.miembroId.toUpperCase();
    await sinRepartir(async () => {
      espera(await repartir(l, [cambio(ids[1]!.toUpperCase(), M, M)]), 204);
    });
    await dar(l, ids[1]!.toUpperCase(), llaves.miembroId.toUpperCase(), M);
    expect((await reparto(l))[ids[1]!]?.asignadaA).toBe(llaves.miembroId);
  });
});

describe('formas torcidas', () => {
  const uno = () => cambio(ids[2], rosa.miembroId, rosa.miembroId);
  it('campos de más, tipos cambiados e inyecciones: 400', async () => {
    const cuerpos: unknown[] = [
      {},
      [],
      null,
      { fecha: HOY },
      { fecha: HOY, cambios: [] },
      { fecha: HOY, cambios: {} },
      { fecha: HOY, cambios: [null] },
      { fecha: HOY, cambios: [uno()], sedeId: hotelA.sedeSinRol },
      { fecha: HOY, cambios: [uno()], empresaId: hotelB.empresaId },
      { fecha: HOY, cambios: [{ ...uno(), estado: 'limpia' }] },
      { fecha: HOY, cambios: [{ ...uno(), marcadaEn: '2020-01-01' }] },
      { fecha: HOY, cambios: [{ ...uno(), sedeId: hotelA.sedeSinRol }] },
      { fecha: HOY, cambios: [{ habitacionId: ids[2], miembroId: null }] },
      { fecha: HOY, cambios: [{ ...uno(), habitacionId: [ids[2]] }] },
      { fecha: HOY, cambios: [{ ...uno(), habitacionId: `${ids[2]}}` }] },
      { fecha: HOY, cambios: [{ ...uno(), habitacionId: `${ids[2]},${ids[3]}` }] },
      { fecha: HOY, cambios: [{ ...uno(), miembroId: "x'; DROP TABLE miembros;--" }] },
      { fecha: HOY, cambios: [{ ...uno(), miembroId: '' }] },
      { fecha: HOY, cambios: [{ ...uno(), miembroId: 0 }] },
      { fecha: HOY, cambios: [{ ...uno(), visto: `${rosa.miembroId}\u0000` }] },
    ];
    const fechas = ['hoy', '', 0, null, `${HOY}T00:00:00Z`, '2026-02-30', `${HOY}'--`, [HOY]];
    for (const fecha of fechas) cuerpos.push({ fecha, cambios: [uno()] });
    const [a, b] = [await nueva(), await nueva()];
    await sinRepartir(async () => {
      for (const [i, cuerpo] of cuerpos.entries())
        espera(
          await (i % 2 ? a : b)('PUT', REPARTO, cuerpo),
          400,
          undefined,
          JSON.stringify(cuerpo),
        );
    });
  });

  it('JSON roto, prototipo contaminado y otro tipo de contenido', async () => {
    const e = await persona('ama-de-llaves');
    const cabeceras = { Authorization: `Bearer ${e.token}`, 'X-Gesthor-Sede': hotelA.sedeId };
    const bueno = JSON.stringify({ fecha: HOY, cambios: [uno()] });
    await sinRepartir(async () => {
      for (const crudo of [
        '{',
        bueno.slice(0, -1),
        `${bueno.slice(0, -1)},"__proto__":{"admin":true}}`,
        `{"fecha":"${HOY}","constructor":{"prototype":{}},"cambios":[]}`,
        '['.repeat(5_000),
      ]) {
        const r = await pedir('PUT', REPARTO, { crudo, cabeceras, desde: ipNueva() });
        espera(r, 400, undefined, crudo.slice(0, 60));
      }
      for (const tipo of ['text/plain', 'application/x-www-form-urlencoded', 'application/xml']) {
        const r = await pedir('PUT', REPARTO, {
          crudo: bueno,
          cabeceras: { ...cabeceras, 'Content-Type': tipo },
          desde: ipNueva(),
        });
        expect([400, 415], tipo).toContain(r.estado);
      }
    });
  });

  it('marcar: ids y cuerpos torcidos', async () => {
    const llamar = conToken(rosa.token, hotelA.sedeId);
    const bien = { estado: 'limpia', estadoVisto: 'sucia' };
    await sinRepartir(async () => {
      for (const id of [
        "'%20OR%201=1--",
        '%00',
        '%7B%7D',
        `${ids[4]}%7D`,
        '__proto__',
        '%F0%9F%A7%B9',
      ])
        espera(await llamar('PUT', rutaTarea(id), bien), 404, 'limpieza.tarea_no_encontrada', id);
      expect((await llamar('PUT', rutaTarea('%E0%A4%A'), bien)).estado).toBe(400);
      for (const cuerpo of [
        {},
        { estado: 'limpia' },
        { ...bien, miembroId: llaves.miembroId },
        { ...bien, estado: 'LIMPIA' },
        { ...bien, estado: ['limpia'] },
        { ...bien, estadoVisto: null },
      ])
        espera(
          await llamar('PUT', rutaTarea(ids[4]!), cuerpo),
          400,
          undefined,
          JSON.stringify(cuerpo),
        );
    });
  });
});

it('nada de lo anterior dejó SQL, nombres de tablas ni errores en el registro', () => {
  const registro = registroDesde(marca);
  expect(registro).not.toMatch(FUGA);
  expect(registro).not.toMatch(FUGA_REPARTO);
  expect(registro).not.toMatch(/"level":(50|60)/);
});
