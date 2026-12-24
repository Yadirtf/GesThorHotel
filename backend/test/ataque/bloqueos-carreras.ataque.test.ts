import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { apartar, integros, pedidoBloqueo, sinFuga } from './apoyo-bloqueos';
import { cancelar, cuerpo, limpiar, mover } from './apoyo-cambios';
import { crear, habitaciones, pedidoGrupo, porTurnos } from './apoyo-grupos';
import { estados, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import {
  despedir,
  type Empleado,
  enVenta,
  pedido,
  recepcionistas,
  reservar,
  vendida,
} from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Apartar a la vez que se vende, se mueve, se prorroga o se libera (#93): nunca dos dueños de la misma noche. */
const marca = registroDesde().length;
let dueno: Llamar;
let personal: Empleado[];
const quien = porTurnos(() => personal);

usarIpsDesde(12032);
beforeAll(async () => {
  await limpiar();
  dueno = await como('dueno');
  personal = await recepcionistas(24);
});
afterAll(async () => {
  await despedir();
  await limpiar();
});

const veces = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
/** Los 503 son la cola llena: reintentables y sin efecto. */
const soloEstos = (rs: readonly Respuesta[], permitidos: readonly number[]) => {
  for (const r of rs) {
    expect(permitidos, r.texto).toContain(r.estado);
    sinFuga(r, r.estado, 'carrera');
  }
};

describe('por las últimas habitaciones', () => {
  it('apartar, vender suelta y vender grupo a la vez: nunca más de las que hay', async () => {
    for (let vuelta = 0; vuelta < 5; vuelta += 1) {
      const { tipoId } = await enVenta(dueno, 5);
      const rs = await Promise.all(
        veces(15, async (i) => {
          await esperar(vuelta * (i % 4));
          if (i % 3 === 0) return apartar(quien(), pedidoBloqueo(tipoId, 2));
          return i % 3 === 1
            ? crear(quien(), pedidoGrupo(habitaciones(tipoId, 2)))
            : reservar(quien(), pedido(tipoId));
        }),
      );
      soloEstos(rs, [201, 409, 503]);
      const usadas = rs.reduce((n, r, i) => n + (r.estado === 201 ? (i % 3 === 2 ? 1 : 2) : 0), 0);
      expect(usadas).toBe(5);
      await integros();
    }
  });

  it('dos tipos en orden contrario, con ventas: sin interbloqueos', async () => {
    const [uno, dos] = [await enVenta(dueno, 8), await enVenta(dueno, 8)];
    const rs = await Promise.all(
      veces(12, (i) => {
        const lista = [uno, dos].map((t) => ({ tipoId: t.tipoId, cuantas: 1 }));
        const orden = i % 2 ? lista : lista.reverse();
        return apartar(quien(), pedidoBloqueo(uno.tipoId, 1, { habitaciones: orden }));
      }),
    );
    expect(estados(rs)).toEqual({ 201: 8, 409: 4 });
  });

  it('mover una reserva a la que alguien aparta: gana uno', async () => {
    for (let vuelta = 0; vuelta < 6; vuelta += 1) {
      const origen = await enVenta(dueno, 1);
      const destino = await enVenta(dueno, 1);
      const { p } = await vendida(quien(), origen.tipoId);
      const rs = await Promise.all([
        mover(quien(), p.reservaId, cuerpo(destino.ids[0]!)),
        esperar(vuelta).then(() => apartar(quien(), pedidoBloqueo(destino.tipoId))),
      ]);
      soloEstos(rs, [200, 201, 409]);
      expect(rs.filter((r) => r.estado < 300)).toHaveLength(1);
    }
    await integros();
  });
});

it('cancelar la reserva deja apartar esas noches una sola vez', async () => {
  const { tipoId } = await enVenta(dueno, 1);
  const { p } = await vendida(quien(), tipoId);
  const [cancelada, ...rs] = await Promise.all([
    cancelar(quien(), p.reservaId),
    ...veces(4, (i) => esperar(i * 3).then(() => apartar(quien(), pedidoBloqueo(tipoId)))),
  ]);
  sinFuga(cancelada, 200, 'cancelar');
  soloEstos(rs, [201, 409]);
  expect(rs.filter((r) => r.estado === 201).length).toBeLessThanOrEqual(1);
});

it('ninguna carrera dejó dobles dueños, bloqueos a medias ni errores del servidor', async () => {
  await integros();
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)/);
});
