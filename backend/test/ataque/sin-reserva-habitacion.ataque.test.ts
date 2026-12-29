import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { comoRol, type TipoSembrado } from './apoyo-disponibilidad';
import { marcar } from './apoyo-estados';
import { consultar, HABITACIONES, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { FUGA_LLEGADAS, limpiarLlegadas, limpias, limpiasEnVenta, niega } from './apoyo-llegadas';
import { cambio, persona, repartir } from './apoyo-reparto';
import { despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import { como, estadoEnBase, sedeNueva, SEDES } from './apoyo-sedes';
import {
  aMedias,
  COMPLETA,
  FALLO_DEL_SERVIDOR,
  NADA,
  noRecibe,
  pedido,
  rastro,
  recibido,
  recibir,
} from './apoyo-sin-reserva';
import { usarIpsDesde } from './cliente';

/** Mientras cambia la habitación o la sede (#103): no se entrega una sucia, apagada ni de una sede cerrada. */
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
let dueno: Llamar;
let personal: Empleado[];
let t: TipoSembrado;
let [turno, habitacion] = [0, -1];
const alguien = (): Llamar => personal[(turno += 1) % personal.length]!.llamar;
const otra = (): string => t.ids[(habitacion += 1)]!;

usarIpsDesde(46848);
beforeAll(async () => {
  await limpiarLlegadas();
  dueno = await como('dueno');
  t = await limpiasEnVenta(dueno, 45);
  personal = await recepcionistas(8);
});
afterAll(async () => {
  await despedir();
  await limpiarLlegadas();
});

describe('la limpieza', () => {
  it('espera a quien la está marcando y lo respeta', async () => {
    for (const [estado, codigo] of [
      ['sucia', 'llegada.habitacion_no_lista'],
      ['fuera-de-servicio', 'reserva.habitacion_ocupada'],
    ] as const) {
      const id = otra();
      const p = pedido(t.tipoId, id);
      const contexto = { empresaId: hotelA.empresaId, activa: hotelA.sedeId };
      const enCurso = await comoRol(contexto, async (c) => {
        await c.query('SELECT 1 FROM habitaciones WHERE id = $1 FOR NO KEY UPDATE', [id]);
        await c.query('UPDATE estados_habitacion SET estado = $2 WHERE habitacion_id = $1', [
          ...[id, estado],
        ]);
        const r = recibir(alguien(), p);
        await esperar(400);
        return { r };
      });
      niega(await enCurso.r, codigo);
      expect(await rastro(p.reservaId)).toEqual(NADA);
    }
  });

  it('marcarla sucia a la vez: o se entrega limpia o no queda nada', async () => {
    for (let i = 0; i < 8; i += 1) {
      const id = otra();
      const p = pedido(t.tipoId, id);
      const [llega, marcada] = await Promise.all([
        recibir(alguien(), p),
        // Vender comprueba más antes de tomar la habitación: con ventaja gana unas veces cada uno.
        esperar(i * 4).then(() => marcar(dueno, id, 'sucia', 'limpia')),
      ]);
      expect(marcada.estado, marcada.texto).toBe(204);
      if (llega.estado !== 201) niega(llega, 'llegada.habitacion_no_lista');
      expect(await rastro(p.reservaId)).toEqual(llega.estado === 201 ? COMPLETA : NADA);
    }
  });

  it('repartir las mismas en orden contrario: ninguno se traba', async () => {
    const jefa = await persona('ama-de-llaves');
    const camarera = await persona('camarera');
    for (let i = 0; i < 6; i += 1) {
      const mias = [otra(), otra(), otra()];
      const [reparte, ...llegan] = await Promise.all([
        repartir(
          jefa.llamar,
          [...t.ids]
            .reverse()
            .map((id) => cambio(id, camarera.miembroId, i ? camarera.miembroId : null)),
        ),
        ...mias.map((id) => recibir(alguien(), pedido(t.tipoId, id))),
      ]);
      expect([204, 409], reparte.texto).toContain(reparte.estado);
      for (const r of llegan) expect(r.estado, r.texto).toBe(201);
    }
  });
});

describe('sacarla de la venta', () => {
  it('desactivar la habitación: gana uno y nunca queda alguien en una apagada', async () => {
    for (let i = 0; i < 8; i += 1) {
      const id = otra();
      const p = pedido(t.tipoId, id);
      const [llega, apagada] = await Promise.all([
        recibir(alguien(), p),
        esperar(i * 4).then(() => dueno('POST', `${HABITACIONES}/${id}/desactivar`)),
      ]);
      expect([llega.estado, apagada.estado].sort(), apagada.texto).toEqual(
        llega.estado === 201 ? [201, 409] : [204, 409],
      );
      if (llega.estado !== 201) {
        niega(llega, 'reserva.habitacion_ocupada');
        await noRecibe(alguien(), pedido(t.tipoId, id), 'reserva.habitacion_ocupada');
      }
      expect(await rastro(p.reservaId)).toEqual(llega.estado === 201 ? COMPLETA : NADA);
    }
  });

  it('desactivar la sede: o se recibe antes, o no se recibe', async () => {
    for (let i = 0; i < 5; i += 1) {
      const sede = await sedeNueva(dueno);
      const suyo = await limpiasEnVenta(await como('dueno', 'hotelA', sede), 1);
      const [e] = await recepcionistas(1, 'hotelA', sede);
      const p = pedido(suyo.tipoId, suyo.ids[0]!);
      const [llega, cerrada] = await Promise.all([
        recibir(e!.llamar, p),
        esperar(i * 8).then(() => dueno('POST', `${SEDES}/${sede}/desactivar`)),
      ]);
      expect([201, 403, 409], llega.texto).toContain(llega.estado);
      expect([204, 409], cerrada.texto).toContain(cerrada.estado);
      // Con alguien adentro la sede no se cierra, y cerrada no recibe a nadie.
      const activa = (await estadoEnBase(sede)) === 'activa';
      expect(activa).toBe(llega.estado === 201);
      expect(await rastro(p.reservaId)).toEqual(llega.estado === 201 ? COMPLETA : NADA);
      if (!activa) {
        const tarde = pedido(suyo.tipoId, suyo.ids[0]!);
        expect([403, 409]).toContain((await recibir(e!.llamar, tarde)).estado);
        expect(await rastro(tarde.reservaId)).toEqual(NADA);
      }
    }
  });
});

it('la recién usada por quien no se quedó no se entrega sin limpiarla', async () => {
  const id = otra();
  const { p } = await recibido(alguien(), t.tipoId, id);
  const deshacer = { llegadaId: p.llegadaId, motivo: 'no-se-quedo' };
  const ruta = `/api/v1/reservas/${p.reservaId}`;
  expect((await alguien()('POST', `${ruta}/llegada/deshacer`, deshacer)).estado).toBe(200);
  const cancelar = { motivo: 'huesped', penalidadVista: '0.00' };
  expect((await alguien()('POST', `${ruta}/cancelacion`, cancelar)).estado).toBe(200);
  await noRecibe(alguien(), pedido(t.tipoId, id), 'llegada.habitacion_no_lista');
  await limpias([id]);
  await recibido(alguien(), t.tipoId, id);
});

it('nada a medias, nadie en una apagada y ni un bloqueo cruzado', async () => {
  expect(await aMedias()).toBe(0);
  const apagadas = await consultar(
    `SELECT 1 FROM estadias e JOIN habitaciones h ON h.id = e.habitacion_id AND h.empresa_id = e.empresa_id
      WHERE h.estado <> 'activa' AND e.liberada_por IS NULL AND e.empresa_id = $1`,
    [hotelA.empresaId],
  );
  expect(apagadas).toHaveLength(0);
  const registro = registroDesde(marca);
  expect(registro).not.toMatch(FALLO_DEL_SERVIDOR);
  expect(registro).not.toMatch(FUGA_LLEGADAS);
});
