import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { dia, tipoCon } from './apoyo-disponibilidad';
import { cambiosDe, cuadran, guardado, marcar } from './apoyo-estados';
import { consultar, estados, FUGA, HABITACIONES, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import {
  cambio,
  dar,
  FUGA_REPARTO,
  hechosDe,
  marcarTarea,
  numeroDe,
  persona,
  repartir,
  reparto,
} from './apoyo-reparto';
import { cruces, despedir, type Empleado, enVenta, pedido, reservar } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Repartir y marcar a la vez (#89), mientras cambian la habitación, la persona o las ventas: sin 500 ni interbloqueos. */
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
let jefas: Empleado[];
let limpian: Empleado[];
let dueno: Llamar;

usarIpsDesde(62);
beforeAll(async () => {
  await restaurarHoteles();
  limpian = [];
  for (let i = 0; i < 3; i += 1) limpian.push(await persona('camarera'));
});
beforeEach(async () => {
  // Cada caso con su cupo: 30 repartos por minuto y cuenta.
  jefas = [await persona('ama-de-llaves'), await persona('ama-de-llaves')];
  dueno = await como('dueno');
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

const veces = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
const nuevas = async (n: number) => (await tipoCon(dueno, n)).ids;
const jefa = (i: number): Llamar => jefas[i % 2]!.llamar;
const quien = (i: number): string => limpian[i % 3]!.miembroId;
const solo = (rs: readonly Respuesta[], permitidos: readonly number[]): void => {
  for (const r of rs) {
    expect(permitidos, r.texto).toContain(r.estado);
    expect(r.texto).not.toMatch(FUGA);
    if (r.estado > 399) expect(r.texto).not.toMatch(FUGA_REPARTO);
  }
};

describe('repartir contra repartir', () => {
  it('quince lotes iguales para tres personas: gana una entera y las demás reciben 409', async () => {
    const ids = await nuevas(12);
    const rs = await Promise.all(
      veces(15, (i) => {
        const orden = i % 2 ? [...ids].reverse() : ids;
        return repartir(
          jefa(i),
          orden.map((id) => cambio(id, quien(i))),
        );
      }),
    );
    expect(estados(rs)).toEqual({ 204: 5, 409: 10 });
    const filas = await reparto(jefa(0));
    expect(new Set(ids.map((id) => filas[id]!.asignadaA)).size).toBe(1);
    expect(await hechosDe(await numeroDe(ids[0]!))).toHaveLength(1);
  });

  it('lotes que se cruzan a medias: todo o nada, sin habitaciones de dos lotes', async () => {
    const ids = await nuevas(9);
    const lotes = [ids.slice(0, 6), ids.slice(3).reverse(), [...ids.slice(6), ...ids.slice(0, 3)]];
    const rs = await Promise.all(
      lotes.map((l, i) =>
        repartir(
          jefa(i),
          l.map((id) => cambio(id, quien(i))),
        ),
      ),
    );
    // Cada par comparte tres habitaciones: solo cabe un ganador.
    expect(estados(rs)).toEqual({ 204: 1, 409: 2 });
    const gano = rs.findIndex((r) => r.estado === 204);
    const filas = await reparto(jefa(0));
    for (const id of ids)
      expect(filas[id]!.asignadaA).toBe(lotes[gano]!.includes(id) ? quien(gano) : null);
  });
});

describe('marcar mientras algo cambia', () => {
  it('reasignar: quien la pierde no la marca después, y los hechos cuadran', async () => {
    for (const id of await nuevas(5)) {
      await dar(jefa(0), id, quien(0));
      const rs = await Promise.all([
        ...veces(3, () => marcarTarea(limpian[0]!.llamar, id)),
        repartir(jefa(1), [cambio(id, quien(1), quien(0))]),
        ...veces(3, () => marcarTarea(limpian[1]!.llamar, id)),
        marcar(jefa(0), id, 'inspeccionada'),
      ]);
      expect(rs[3]?.estado, rs[3]?.texto).toBe(204);
      solo(rs, [204, 404, 409]);
      expect((await marcarTarea(limpian[0]!.llamar, id)).estado).toBe(404);
      cuadran(await cambiosDe(id), (await guardado(id))!);
    }
  });

  it('desactivar o eliminar la habitación: sin 500 y sin repartos huérfanos', async () => {
    const ids = await nuevas(8);
    const e = await persona('camarera');
    const todas = ids.map((id) => cambio(id, e.miembroId));
    expect((await repartir(jefa(0), todas)).estado).toBe(204);
    for (const [i, id] of ids.entries()) {
      const inventario =
        i % 2
          ? dueno('DELETE', `${HABITACIONES}/${id}`)
          : dueno('POST', `${HABITACIONES}/${id}/desactivar`);
      const rs = await Promise.all([
        marcarTarea(e.llamar, id),
        repartir(jefa(1), [cambio(id, quien(1), e.miembroId)]),
        inventario,
        marcarTarea(e.llamar, id, 'sucia', 'limpia'),
        repartir(
          jefa(0),
          [...ids].reverse().map((x) => cambio(x, null, e.miembroId)),
        ),
      ]);
      expect(rs[2].estado, rs[2].texto).toBe(204);
      solo(rs, [204, 404, 409]);
      expect((await marcarTarea(e.llamar, id)).estado).toBe(404);
    }
    const huerfanas = await consultar(
      `SELECT 1 FROM asignaciones_limpieza a LEFT JOIN habitaciones h
          ON (h.empresa_id, h.sede_id, h.id) = (a.empresa_id, a.sede_id, a.habitacion_id)
        WHERE a.empresa_id = $1 AND h.id IS NULL`,
      [hotelA.empresaId],
    );
    expect(huerfanas).toEqual([]);
  });

  it('vender el mismo tipo, repartirlo, marcarlo y editarlo a la vez: nada se interbloquea', async () => {
    const t = await enVenta(dueno, 8);
    const vende = await persona('recepcion');
    for (let ronda = 0; ronda < 3; ronda += 1) {
      const antes = await reparto(jefa(0));
      const lote = (i: number) =>
        [...t.ids].reverse().map((id) => cambio(id, quien(i), antes[id]!.asignadaA));
      const rs = await Promise.all([
        ...veces(5, () =>
          reservar(
            vende.llamar,
            pedido(t.tipoId, { entrada: dia(ronda * 3), salida: dia(ronda * 3 + 2) }),
          ),
        ),
        ...veces(3, (i) => repartir(jefa(i), lote(i + ronda))),
        ...t.ids.map((id, i) => marcar(jefa(i), id, i % 2 ? 'limpia' : 'fuera-de-servicio')),
        ...t.ids.slice(0, 6).map((id, i) => marcarTarea(limpian[i % 3]!.llamar, id)),
        dueno('PATCH', `${HABITACIONES}/${t.ids[0]}`, {
          numero: `V${ronda}-${t.ids[0]!.slice(0, 5)}`,
        }),
      ]);
      solo(rs, [200, 201, 204, 404, 409]);
    }
    expect(await cruces()).toBe(0);
  });
});

describe('la persona cambia en mitad', () => {
  it('dada de baja o sin rol mientras marca y le reparten: después no puede nada y se lee como nadie', async () => {
    for (const via of ['desactivar', 'roles'] as const) {
      const e = await persona('camarera');
      const ids = await nuevas(4);
      await dar(jefa(0), ids[0]!, e.miembroId);
      const ruta = `/api/v1/equipo/${e.miembroId}/${via}`;
      const [baja, ...rs] = await Promise.all([
        via === 'roles' ? dueno('PUT', ruta, { roles: [] }) : dueno('POST', ruta),
        ...veces(4, (i) =>
          marcarTarea(e.llamar, ids[0]!, i % 2 ? 'sucia' : 'limpia', i % 2 ? 'limpia' : 'sucia'),
        ),
        ...ids.slice(1).map((id, i) => repartir(jefa(i), [cambio(id, e.miembroId)])),
      ]);
      expect(baja.estado, baja.texto).toBeLessThan(300);
      solo(rs, [204, 401, 403, 409]);
      expect([401, 403]).toContain((await marcarTarea(e.llamar, ids[0]!)).estado);
      const filas = await reparto(jefa(0));
      for (const id of ids) expect(filas[id]!.asignadaA).toBeNull();
      const tarde = await repartir(jefa(0), [cambio(ids[1]!, e.miembroId)]);
      expect(tarde.json?.codigo).toBe('limpieza.persona_no_disponible');
      await dar(jefa(0), ids[0]!, quien(0));
    }
  });
});

it('después de todo, ni interbloqueos ni errores en el registro', () => {
  expect(registroDesde(marca)).not.toMatch(FUGA);
  expect(registroDesde(marca)).not.toMatch(/deadlock|40P01|55P03|"level":(50|60)/);
});
