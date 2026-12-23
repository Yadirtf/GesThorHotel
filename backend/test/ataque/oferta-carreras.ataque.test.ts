import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import type { Sesion } from './apoyo-dispositivos';
import { consultar, estados } from './apoyo-habitaciones';
import {
  dejarBorrador,
  enviar,
  CONSOLA,
  fotoOfertas,
  guardar,
  operador,
  plan,
  publica,
  publicar,
  quitarOperadores,
  revisionActual,
} from './apoyo-oferta';
import { usarIpsDesde } from './cliente';

/** Guardar y publicar a la vez (#219): gana uno, no se mezclan revisiones y lo publicado no se repite ni cambia. */
const { hotelA, hotelB } = inject('entorno');
let ana: Sesion;
let beto: Sesion;

usarIpsDesde(75);
beforeAll(async () => {
  await quitarOperadores();
  ana = await operador(hotelA.administrador);
  beto = await operador(hotelB.administrador);
});
afterAll(quitarOperadores);

const planesDe = async (numero: number) =>
  consultar<{ nombre: string; precio: string }>(
    `SELECT nombre, precio_habitacion::text AS precio FROM plataforma.oferta_planes WHERE numero = $1 ORDER BY orden`,
    [numero],
  );
const publicaciones = async () =>
  (
    await consultar<{ n: number }>(
      'SELECT count(*)::int AS n FROM plataforma.ofertas WHERE numero > 0',
      [],
    )
  )[0]!.n;

describe('en paralelo', () => {
  it('de 10 guardados sobre la misma revisión entra uno, entero', async () => {
    const revision = await revisionActual();
    const planes = Array.from({ length: 10 }, (_, i) => [
      plan({ nombre: `Par ${i} a` }),
      plan({ nombre: `Par ${i} b` }),
    ]);
    const rs = await Promise.all(
      planes.map((p, i) =>
        guardar((i % 2 ? ana : beto).token, { revision, planes: p, sueltos: [] }),
      ),
    );
    expect(estados(rs)).toEqual({ 200: 1, 409: 9 });
    const gana = rs.findIndex((r) => r.estado === 200);
    expect(rs[gana]!.json).toEqual({ revision: revision + 1 });
    expect((await planesDe(0)).map((p) => p.nombre)).toEqual([`Par ${gana} a`, `Par ${gana} b`]);
    expect(await revisionActual()).toBe(revision + 1);
  });

  it('publicar 8 veces a la vez y otra después da la misma publicación, una sola', async () => {
    const revision = await dejarBorrador(ana.token);
    const antes = await publicaciones();
    const rs = await Promise.all(
      Array.from({ length: 8 }, (_, i) => publicar((i % 2 ? ana : beto).token, revision)),
    );
    expect(estados(rs)).toEqual({ 200: 8 });
    expect(new Set(rs.map((r) => r.json?.numero)).size).toBe(1);
    const foto = await fotoOfertas();
    expect((await publicar(beto.token, revision)).json).toEqual(rs[0]!.json);
    expect(await fotoOfertas()).toEqual(foto);
    expect(await publicaciones()).toBe(antes + 1);
  });

  it('guardar mientras se publica: sale lo revisado o nada, nunca lo que se está guardando', async () => {
    for (let vuelta = 0; vuelta < 5; vuelta += 1) {
      const revision = await dejarBorrador(ana.token, [plan({ nombre: 'Revisado' })]);
      const antes = await publicaciones();
      const colado = {
        revision,
        planes: [plan({ nombre: 'Colado', precioHabitacion: '1000' })],
        sueltos: [],
      };
      const [g, p] = await Promise.all([
        guardar(beto.token, colado),
        publicar(ana.token, revision),
        enviar(ana.token, 'GET', CONSOLA),
      ]);
      expect(g.estado, g.texto).toBe(200);
      expect([200, 409], p.texto).toContain(p.estado);
      expect(await publicaciones()).toBe(antes + (p.estado === 200 ? 1 : 0));
      if (p.estado === 200)
        expect(await planesDe(p.json?.numero as number)).toEqual([
          { nombre: 'Revisado', precio: '6000.00' },
        ]);
    }
  });

  it('la pública y la consola nunca muestran una oferta a medias mientras se edita', async () => {
    const vistas = Promise.all(
      Array.from({ length: 60 }, (_, i) => (i % 2 ? publica() : enviar(ana.token, 'GET', CONSOLA))),
    );
    let revision = await revisionActual();
    for (let i = 0; i < 8; i += 1) revision = await dejarBorrador(beto.token, [plan(), plan()]);
    for (const r of await vistas) {
      expect(r.estado, r.texto).toBe(200);
      const vista = (r.json?.borrador ?? r.json) as { planes: unknown[] };
      expect(vista.planes.length).toBeGreaterThan(0);
    }
    expect(await revisionActual()).toBe(revision);
  });
});

describe('publicar', () => {
  it('una revisión vieja, futura o un borrador que no se puede vender: 409 y no publica', async () => {
    const vieja = await dejarBorrador(ana.token);
    const vacio = await dejarBorrador(ana.token, []);
    const antes = await fotoOfertas();
    for (const [revision, codigo] of [
      [vieja, 'oferta.borrador_cambio'],
      [vacio + 1, 'oferta.borrador_cambio'],
      [vacio, 'oferta.sin_planes'],
    ] as const) {
      const r = await publicar(ana.token, revision);
      expect(r.json).toMatchObject({ estado: 409, codigo });
    }
    expect(await fotoOfertas()).toEqual(antes);
  });

  it('en una hora no pasan más de 20 por cuenta, ni desde muchas redes', async () => {
    const caro = await operador(hotelA);
    const revision = await dejarBorrador(caro.token);
    const rs = await Promise.all(Array.from({ length: 30 }, () => publicar(caro.token, revision)));
    const n = estados(rs);
    expect(n[200] ?? 0).toBeLessThanOrEqual(20);
    expect(n[429] ?? 0).toBeGreaterThanOrEqual(10);
    expect((n[200] ?? 0) + (n[429] ?? 0)).toBe(30);
  });
});
