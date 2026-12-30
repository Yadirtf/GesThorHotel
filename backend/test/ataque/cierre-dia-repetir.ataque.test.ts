import { afterAll, beforeAll, beforeEach, expect, inject, it } from 'vitest';
import {
  AYER,
  cerrados,
  cerradoHasta,
  cerrar,
  eventosDeCierre,
  INTACTA,
  limpiarCierres,
  marca,
  marcada,
  niega,
  noche,
  pedido,
  quedo,
  reservada,
  sinCierres,
  sinFuga,
} from './apoyo-cierre';
import { estados, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { limpiasEnVenta } from './apoyo-llegadas';
import { despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Varias personas cierran a la vez la misma sede (#109): un solo cierre, sin huecos y sin callar una marca. */
const registro = registroDesde().length;
const { hotelA } = inject('entorno');
let personal: Empleado[];
let ids: readonly string[];
let [turno, usadas] = [0, 0];

usarIpsDesde(54016);
beforeAll(async () => {
  await limpiarCierres();
  personal = await recepcionistas(16);
  ({ ids } = await limpiasEnVenta(await como('dueno'), 3));
});
afterAll(async () => {
  await despedir();
  await limpiarCierres();
});
beforeEach(async () => {
  await sinCierres();
});
const alguien = (): Llamar => personal[(turno += 1) % personal.length]!.llamar;
const una = async () => ({
  id: await reservada(hotelA.empresaId, ids[(usadas += 1) - 1]!),
});

it('doce iguales con la misma marca: todos bien, un cierre, un evento y un cobro', async () => {
  const { id } = await una();
  const antes = (await eventosDeCierre(hotelA.sedeId)).length;
  const rs = await Promise.all(
    personal.slice(0, 12).map((e) => cerrar(e.llamar, pedido([marca(id)]))),
  );
  expect(estados(rs)).toEqual({ 200: 12 });
  expect(await cerrados(hotelA.sedeId)).toEqual([AYER]);
  expect(await eventosDeCierre(hotelA.sedeId)).toHaveLength(antes + 1);
  expect(await quedo(id)).toEqual(marcada());
});

it('con marcas distintas gana uno; al otro se le dice y la suya no se aplica', async () => {
  const [a, b] = [await una(), await una()];
  const rs = await Promise.all([a, b].map(({ id }) => cerrar(alguien(), pedido([marca(id)]))));
  expect(estados(rs)).toEqual({ 200: 1, 409: 1 });
  niega(
    rs.find((r) => r.estado === 409)!,
    'cierre.ya_cerrado',
  );
  for (const [i, { id }] of [a, b].entries())
    expect(await quedo(id)).toEqual(rs[i]!.estado === 200 ? marcada() : INTACTA);
});

it('con tramos distintos: siempre seguidos, y nunca pasa de donde pidió quien ganó', async () => {
  for (let i = 0; i < 4; i += 1) {
    await cerradoHasta(hotelA, noche(-9));
    const rs = await Promise.all(
      [-6, -1, -4, -8].map((hasta) =>
        cerrar(alguien(), pedido([], { desde: noche(-8), hasta: noche(hasta) })),
      ),
    );
    for (const r of rs.filter((x) => x.estado !== 200)) niega(r, 'cierre.cambio');
    const quedaron = await cerrados(hotelA.sedeId);
    expect(quedaron).toEqual(quedaron.map((_, d) => noche(-9 + d)));
    expect([2, 4, 6, 9]).toContain(quedaron.length);
  }
});

it('una ráfaga mayor que la fila de la sede no da 500: o cierra o pide esperar', async () => {
  const rs = await Promise.all(
    Array.from({ length: 24 }, (_, i) => cerrar(personal[i % 16]!.llamar)),
  );
  for (const r of rs) {
    expect([200, 503], r.texto).toContain(r.estado);
    sinFuga(r, r.estado, 'ráfaga');
  }
  expect(await cerrados(hotelA.sedeId)).toEqual([AYER]);
});

it('nada de eso dejó errores del servidor en el registro', () => {
  expect(registroDesde(registro)).not.toMatch(/"level":(50|60)|deadlock|40P01|"estado":500/);
});
