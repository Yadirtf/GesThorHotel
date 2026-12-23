import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { buscar, comoRol, dia, enDias, libres, sinFuga } from './apoyo-disponibilidad';
import { dejar, guardado, marcar, personalCon } from './apoyo-estados';
import { consultar, estados, HABITACIONES, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import {
  choque,
  cruces,
  despedir,
  type Empleado,
  enVenta,
  pedido,
  recepcionistas,
  reservar,
  vendida,
} from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Fuera de servicio (#81, ADR-0018 §5): hoy no se vende, desde mañana sí, y lo ya vendido no se toca. */
const { hotelA } = inject('entorno');
const enCentro = { empresaId: hotelA.empresaId, activa: hotelA.sedeId };
const HOY = { entrada: dia(0), salida: dia(1), totalVisto: '120000.00' };
const MANANA = { entrada: dia(1), salida: dia(2), totalVisto: '120000.00' };
const marca = registroDesde().length;
let admin: Llamar;
let vende: Empleado[];
let repara: Empleado;

usarIpsDesde(56);
beforeAll(async () => {
  await restaurarHoteles();
  vende = await recepcionistas(4);
  repara = await personalCon('mantenimiento');
});
beforeEach(async () => {
  admin = await como('administrador');
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

const cuantas = async (tipoId: string, desde: number, hasta: number) => {
  const r = await vende[0]!.llamar('GET', buscar(dia(desde), dia(hasta)));
  sinFuga(r, 200, 'cotizar');
  return libres(r)[tipoId];
};
const habitacionDe = async (r: Respuesta, reservaId: string) => {
  sinFuga(r, 201, 'vender');
  const [e] = await consultar<{ habitacion_id: string }>(
    'SELECT habitacion_id FROM estadias WHERE reserva_id = $1',
    [reservaId],
  );
  return e!.habitacion_id;
};

describe('hoy frente a mañana', () => {
  it('toda estadía que toque hoy se queda sin ella; desde mañana se ofrece y se vende', async () => {
    const { tipoId, ids } = await enVenta(admin, 1);
    await dejar(repara.llamar, ids[0]!, 'fuera-de-servicio');
    for (const [desde, hasta, n] of [
      [-1, 0, 0],
      [-1, 1, 0],
      [0, 1, 0],
      [0, 5, 0],
      [1, 2, 1],
      [10, 12, 1],
    ] as const)
      expect(await cuantas(tipoId, desde, hasta), `${desde} a ${hasta}`).toBe(n);
    const { llamar } = vende[0]!;
    for (const fechas of [
      HOY,
      { entrada: dia(-1), salida: dia(0), totalVisto: '120000.00' },
      { entrada: dia(0), salida: dia(2) },
    ])
      choque(await reservar(llamar, pedido(tipoId, fechas)), 'disponibilidad.agotada');
    await vendida(llamar, tipoId, MANANA);
    // Con otro estado vuelve a ofrecerse hoy, aunque esté sucia.
    await dejar(repara.llamar, ids[0]!, 'sucia', 'fuera-de-servicio');
    await vendida(llamar, tipoId, HOY);
  });

  it('las otras fechas que se proponen nunca son las de hoy', async () => {
    const { ids } = await enVenta(admin, 1);
    const otras = await consultar<{ id: string }>(
      `SELECT id FROM habitaciones WHERE sede_id = $1 AND NOT id = ANY($2)`,
      [hotelA.sedeId, ids],
    );
    for (const { id } of otras) await admin('POST', `${HABITACIONES}/${id}/desactivar`);
    await consultar('UPDATE estados_habitacion SET estado = $2 WHERE sede_id = $1', [
      hotelA.sedeId,
      'fuera-de-servicio',
    ]);
    await dejar(repara.llamar, ids[0]!, 'fuera-de-servicio');
    const r = await vende[0]!.llamar('GET', buscar(dia(0), dia(1)));
    sinFuga(r, 200, 'otras fechas');
    const propuestas = r.json?.otrasFechas as { entrada: string }[];
    expect(propuestas.length).toBeGreaterThan(0);
    for (const { entrada } of propuestas) expect(entrada > dia(0), entrada).toBe(true);
    expect(r.texto).not.toMatch(/servicio/);
  });

  it('se vende otra del tipo, no la dañada; la ya vendida sigue vendida y se puede reintentar', async () => {
    const { tipoId, ids } = await enVenta(admin, 2);
    const { llamar } = vende[1]!;
    await dejar(repara.llamar, ids[0]!, 'fuera-de-servicio');
    const p = pedido(tipoId, HOY);
    const r = await reservar(llamar, p);
    expect(await habitacionDe(r, p.reservaId)).toBe(ids[1]);
    await dejar(repara.llamar, ids[1]!, 'fuera-de-servicio');
    expect((await reservar(llamar, p)).json).toEqual(r.json);
    choque(await reservar(llamar, pedido(tipoId, HOY)), 'disponibilidad.agotada');
  });

  it('la misma habitación (mismo id) dañada en un hotel se vende hoy en el otro', async () => {
    const mia = await enVenta(admin, 1);
    await enVenta(await como('administrador', 'hotelB'), 1, mia);
    const [otro] = await recepcionistas(1, 'hotelB');
    await dejar(repara.llamar, mia.ids[0]!, 'fuera-de-servicio');
    await vendida(otro!.llamar, mia.tipoId, HOY);
    choque(await reservar(vende[1]!.llamar, pedido(mia.tipoId, HOY)), 'disponibilidad.agotada');
  });
});

describe('marcar fuera de servicio mientras se vende la última', () => {
  it('con el cambio sin confirmar, la venta espera y no la vende', async () => {
    const { tipoId, ids } = await enVenta(admin, 1);
    let venta: Promise<Respuesta> | undefined;
    await comoRol(enCentro, async (c) => {
      await c.query('SELECT 1 FROM habitaciones WHERE id = $1 FOR NO KEY UPDATE', [ids[0]]);
      await c.query(`INSERT INTO estados_habitacion VALUES ($1, $2, $3, 'fuera-de-servicio')`, [
        hotelA.empresaId,
        hotelA.sedeId,
        ids[0],
      ]);
      venta = reservar(vende[2]!.llamar, pedido(tipoId, HOY));
      await new Promise((seguir) => setTimeout(seguir, 500));
    });
    choque((await venta)!, 'disponibilidad.agotada');
  });

  it('en veinte rondas a la vez: se vende antes o no se vende; nunca un error ni dos veces', async () => {
    const { tipoId, ids } = await enVenta(admin, 20);
    for (let i = 0; i < 20; i += 4) {
      const rs = await Promise.all(
        ids
          .slice(i, i + 4)
          .flatMap((id, j) => [
            marcar(repara.llamar, id, 'fuera-de-servicio'),
            reservar(vende[j]!.llamar, pedido(tipoId, HOY)),
          ]),
      );
      const de = (resto: number) => estados(rs.filter((_, k) => k % 2 === resto));
      expect(de(0)).toEqual({ 204: 4 });
      for (const r of rs) expect([201, 204, 409], r.texto).toContain(r.estado);
    }
    expect(await cuantas(tipoId, 0, 1)).toBe(0);
    choque(await reservar(vende[3]!.llamar, pedido(tipoId, HOY)), 'disponibilidad.agotada');
    for (const id of ids) expect(await guardado(id)).toBe('fuera-de-servicio');
    expect(await cruces()).toBe(0);
  });

  it('marcar, vender y desactivar la misma a la vez: sin interbloqueos', async () => {
    for (let i = 0; i < 5; i += 1) {
      const { tipoId, ids } = await enVenta(admin, 1);
      const [marcada, venta, apagada] = await Promise.all([
        marcar(repara.llamar, ids[0]!, 'fuera-de-servicio'),
        reservar(vende[i % 4]!.llamar, pedido(tipoId, HOY)),
        admin('POST', `${HABITACIONES}/${ids[0]}/desactivar`),
      ]);
      expect([204, 409], marcada.texto).toContain(marcada.estado);
      expect([201, 409], venta.texto).toContain(venta.estado);
      expect(apagada.estado, apagada.texto).toBe(venta.estado === 201 ? 409 : 204);
    }
    sinFuga(await vende[0]!.llamar('GET', enDias()), 200, 'sigue en pie');
    expect(registroDesde(marca)).not.toMatch(/"level":(50|60)|deadlock/);
  });
});
