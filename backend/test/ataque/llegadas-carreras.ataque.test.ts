import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { correr, cuerpo, descuadradas, mover } from './apoyo-cambios';
import { comoRol, type TipoSembrado } from './apoyo-disponibilidad';
import { marcar } from './apoyo-estados';
import { consultar, estados, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import {
  anotado,
  entraHoy,
  FUGA_LLEGADAS,
  limpiarLlegadas,
  limpiasEnVenta,
  llegar,
  niega,
  pedido,
  sinFuga,
} from './apoyo-llegadas';
import { cruces, despedir, type Empleado, recepcionistas, RESERVAS } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** El check-in a la vez que todo lo demás (#98): una sola llegada y nunca alojado y cancelado, movido o en una sucia. */
const marca = registroDesde().length;
const { hotelA } = inject('entorno');
let dueno: Llamar;
let personal: Empleado[];
let enPlaya: Empleado[];
let t: TipoSembrado;
let turno = 0;

usarIpsDesde(29440);
beforeAll(async () => {
  await limpiarLlegadas();
  dueno = await como('dueno');
  personal = await recepcionistas(12);
  enPlaya = await recepcionistas(2, 'hotelA', hotelA.sedeSinRol);
  t = await limpiasEnVenta(dueno, 50);
});
afterAll(async () => {
  await despedir();
  await limpiarLlegadas();
});
const alguien = (): Llamar => personal[(turno += 1) % personal.length]!.llamar;
let habitacion = 0;
/** Una reserva para hoy en una habitación limpia que nadie más usa en este archivo. */
async function lista() {
  const habitacionId = t.ids[(habitacion += 1)]!;
  return { habitacionId, id: await entraHoy(alguien(), t.tipoId, habitacionId) };
}
const REGISTRADA = 'reservas.llegada-registrada';

describe('contra otro check-in', () => {
  it('doce con el mismo id: todos 200 y una llegada; con ids distintos, gana uno', async () => {
    const [a, b] = [await lista(), await lista()];
    const p = pedido();
    const iguales = await Promise.all(personal.map((e) => llegar(e.llamar, a.id, p)));
    expect(estados(iguales)).toEqual({ 200: 12 });
    for (const r of iguales) expect(r.json).toEqual(iguales[0]!.json);
    const distintos = await Promise.all(personal.map((e) => llegar(e.llamar, b.id, pedido())));
    expect(estados(distintos)).toEqual({ 200: 1, 409: 11 });
    for (const r of distintos.filter((x) => x.estado === 409)) niega(r, 'llegada.ya_registrada');
    for (const { id } of [a, b])
      expect(await anotado(id)).toMatchObject({ llegadas: 1, version: 2, eventos: [REGISTRADA] });
  });

  it('un mismo id en dos reservas de la sede, o en dos sedes a la vez: solo una lo usa', async () => {
    const [a, b] = [await lista(), await lista()];
    const p = pedido();
    const rs = await Promise.all([a, b].map(({ id }) => llegar(alguien(), id, p)));
    expect(estados(rs)).toEqual({ 200: 1, 409: 1 });
    niega(
      rs.find((r) => r.estado === 409)!,
      'llegada.id_en_uso',
    );
    // Entre sedes no comparten turno: lo resuelve la base.
    const alla = await limpiasEnVenta(await como('dueno', 'hotelA', hotelA.sedeSinRol), 6);
    for (let i = 0; i < 6; i += 1) {
      const [aqui, otra] = [
        await lista(),
        await entraHoy(enPlaya[i % 2]!.llamar, alla.tipoId, alla.ids[i]!),
      ];
      const mismo = pedido();
      const dos = await Promise.all([
        llegar(alguien(), aqui.id, mismo),
        llegar(enPlaya[i % 2]!.llamar, otra, mismo),
      ]);
      expect(estados(dos)).toEqual({ 200: 1, 409: 1 });
      niega(
        dos.find((r) => r.estado === 409)!,
        'llegada.id_en_uso',
      );
    }
  });
});

describe('contra lo demás', () => {
  it('cancelar o marcar que no llegó: o se aloja o se cancela, nunca las dos', async () => {
    for (let i = 0; i < 10; i += 1) {
      const { id } = await lista();
      const noShow = i % 2 === 1;
      if (noShow) await correr(id, -1, 1);
      const [llego, cancelada] = await Promise.all([
        esperar(i % 3).then(() => llegar(alguien(), id, pedido({ yaEstaba: noShow }))),
        esperar(i % 4).then(() =>
          alguien()('POST', `${RESERVAS}/${id}/cancelacion`, {
            ...{ motivo: noShow ? 'no-show' : 'huesped', penalidadVista: '0.00' },
          }),
        ),
      ]);
      expect([llego.estado, cancelada.estado].sort(), cancelada.texto).toEqual([200, 409]);
      if (llego.estado === 200) niega(cancelada, 'reserva.ya_llego');
      else niega(llego, 'reserva.ya_cancelada');
      const [{ sueltas } = { sueltas: -1 }] = await consultar<{ sueltas: number }>(
        `SELECT (count(liberada_por) + (SELECT count(*) FROM cancelaciones WHERE reserva_id = $1))::int AS sueltas
           FROM estadias WHERE reserva_id = $1`,
        [id],
      );
      expect(sueltas).toBe(llego.estado === 200 ? 0 : 2);
    }
  });

  it('mover: se aloja en la que miraba o se mueve, y nunca queda alojado en una sucia', async () => {
    for (let i = 0; i < 8; i += 1) {
      const { id } = await lista();
      const destino = t.ids[(habitacion += 1)]!;
      const [llego, movida] = await Promise.all([
        esperar(i % 3).then(() => llegar(alguien(), id)),
        esperar(i % 4).then(() => mover(alguien(), id, cuerpo(destino, [0, 2]))),
      ]);
      expect([llego.estado, movida.estado].sort(), movida.texto).toEqual([200, 409]);
      if (movida.estado === 200) niega(llego, 'reserva.cambio_entretanto');
      else expect(['reserva.ya_llego', 'reserva.cambio_entretanto']).toContain(movida.json?.codigo);
    }
    expect([await cruces(), await descuadradas()]).toEqual([0, 0]);
  });

  it('ensuciarla o sacarla de servicio: el check-in espera a quien la está marcando y lo respeta', async () => {
    for (const estado of ['sucia', 'fuera-de-servicio']) {
      const { id, habitacionId } = await lista();
      const enCurso = await comoRol(
        { empresaId: hotelA.empresaId, activa: hotelA.sedeId },
        async (c) => {
          await c.query('SELECT 1 FROM habitaciones WHERE id = $1 FOR NO KEY UPDATE', [
            habitacionId,
          ]);
          await c.query('UPDATE estados_habitacion SET estado = $2 WHERE habitacion_id = $1', [
            ...[habitacionId, estado],
          ]);
          const r = llegar(alguien(), id);
          await esperar(400);
          return { r };
        },
      );
      niega(await enCurso.r, 'llegada.habitacion_no_lista');
    }
    for (let i = 0; i < 6; i += 1) {
      const { id, habitacionId } = await lista();
      const [llego, marcada] = await Promise.all([
        esperar(i % 3).then(() => llegar(alguien(), id)),
        esperar(i % 4).then(() => marcar(dueno, habitacionId, 'sucia', 'limpia')),
      ]);
      sinFuga(marcada, 204, 'marcar');
      if (llego.estado !== 200) niega(llego, 'llegada.habitacion_no_lista');
    }
  });
});

it('ninguna carrera dejó errores del servidor ni nombres de la base en el registro', () => {
  const registro = registroDesde(marca);
  expect(registro).not.toMatch(/"level":(50|60)/);
  expect(registro).not.toMatch(FUGA_LLEGADAS);
});
