import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cancelar, limpiar } from './apoyo-cambios';
import { type TipoSembrado } from './apoyo-disponibilidad';
import {
  agregar,
  crear,
  habitaciones,
  integros,
  pedidoGrupo,
  porTurnos,
  reservasEn,
  sinFuga,
  vendido,
  venta,
  ver,
} from './apoyo-grupos';
import { consultar, estados, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import {
  despedir,
  type Empleado,
  enVenta,
  pedido,
  recepcionistas,
  reservar,
} from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Grupos a la vez que otras ventas o que alguien apaga lo que se vende (#93): ni sobreventa ni grupos a medias. */
const marca = registroDesde().length;
let dueno: Llamar;
let personal: Empleado[];
const quien = porTurnos(() => personal);

usarIpsDesde(9472);
beforeAll(async () => {
  await limpiar();
  dueno = await como('dueno');
  personal = await recepcionistas(20);
});
afterAll(async () => {
  await despedir();
  await limpiar();
});

const veces = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
const vendidasDe = async (tipoId: string): Promise<number> =>
  (await consultar('SELECT 1 FROM reservas WHERE tipo_id = $1', [tipoId])).length;
/** Los 503 son la cola llena: reintentables y sin efecto. */
const soloEstos = (rs: readonly Respuesta[], permitidos: readonly number[]) => {
  for (const r of rs) {
    expect(permitidos, r.texto).toContain(r.estado);
    sinFuga(r, r.estado, 'carrera');
  }
};

describe('por las últimas habitaciones', () => {
  it('veinte grupos de tres por cinco habitaciones: solo uno', async () => {
    const { tipoId } = await enVenta(dueno, 5);
    const rs = await Promise.all(
      veces(20, () => crear(quien(), pedidoGrupo(habitaciones(tipoId, 3)))),
    );
    soloEstos(rs, [201, 409, 503]);
    expect(estados(rs)[201]).toBe(1);
    expect(await vendidasDe(tipoId)).toBe(3);
  });

  it('grupos contra reservas sueltas: nunca más de las que hay', async () => {
    for (let vuelta = 0; vuelta < 5; vuelta += 1) {
      const { tipoId } = await enVenta(dueno, 5);
      const ventas = veces(12, (i) =>
        esperar(vuelta * i).then(() =>
          i % 3 === 0
            ? crear(quien(), pedidoGrupo(habitaciones(tipoId, 4)))
            : reservar(quien(), pedido(tipoId)),
        ),
      );
      const rs = await Promise.all(ventas);
      soloEstos(rs, [201, 409, 503]);
      const vendidas = await vendidasDe(tipoId);
      expect(vendidas).toBeLessThanOrEqual(5);
      const enRespuestas = rs
        .filter((r) => r.estado === 201)
        .reduce((n, r) => n + (r.json?.reservas ? 4 : 1), 0);
      expect(vendidas).toBe(enRespuestas);
    }
  });

  it('dos tipos pedidos en orden contrario: sin interbloqueos', async () => {
    const uno = await enVenta(dueno, 8);
    const dos = await enVenta(dueno, 8);
    const rs = await Promise.all(
      veces(12, (i) => {
        const lista = [...habitaciones(uno.tipoId, 1), ...habitaciones(dos.tipoId, 1)];
        return crear(quien(), pedidoGrupo(i % 2 ? lista : lista.reverse()));
      }),
    );
    expect(estados(rs)).toEqual({ 201: 8, 409: 4 });
  });
});

describe('el mismo grupo en paralelo', () => {
  let tipo: TipoSembrado;
  beforeAll(async () => {
    tipo = await enVenta(dueno, 50);
  });

  it('idéntico quince veces: un grupo, una respuesta', async () => {
    const p = pedidoGrupo(habitaciones(tipo.tipoId, 3));
    const antes = await vendidasDe(tipo.tipoId);
    const rs = await Promise.all(veces(15, () => crear(quien(), p)));
    expect(estados(rs)).toEqual({ 201: 15 });
    expect(new Set(rs.map((r) => r.texto)).size).toBe(1);
    expect(await vendidasDe(tipo.tipoId)).toBe(antes + 3);
  });

  it('el mismo id con habitaciones distintas: gana uno', async () => {
    const { grupoId } = pedidoGrupo([]);
    const antes = await vendidasDe(tipo.tipoId);
    const rs = await Promise.all(
      veces(15, () => crear(quien(), pedidoGrupo(habitaciones(tipo.tipoId, 2), { grupoId }))),
    );
    expect(estados(rs)).toEqual({ 201: 1, 409: 14 });
    expect(await vendidasDe(tipo.tipoId)).toBe(antes + 2);
  });

  it('las mismas reservas en dos grupos a la vez: solo en uno', async () => {
    const lista = habitaciones(tipo.tipoId, 2);
    const rs = await Promise.all(veces(10, () => crear(quien(), pedidoGrupo(lista))));
    expect(estados(rs)).toEqual({ 201: 1, 409: 9 });
  });
});

describe('más de 100 en un grupo', () => {
  it('ocho envíos de 20 a la vez: 100 y ni una más; una cancelada deja lugar', async () => {
    const { tipoId } = await enVenta(dueno, 50);
    const { tipoId: otro } = await enVenta(dueno, 50);
    const { tipoId: mas } = await enVenta(dueno, 40);
    const { p, ids } = await vendido(quien(), tipoId, 20);
    const de = [tipoId, otro, otro, mas, mas, tipoId, otro, mas];
    const rs = await Promise.all(
      de.map((t) => agregar(quien(), p.grupoId, venta(habitaciones(t, 20)))),
    );
    soloEstos(rs, [201, 409]);
    const enGrupo = async () =>
      reservasEn(await ver(quien(), p.grupoId)).filter((r) => r.cancelacion === null).length;
    expect(await enGrupo()).toBe(100);
    const una = () => agregar(quien(), p.grupoId, venta(habitaciones(mas, 1)));
    const llena = await una();
    expect(llena.json?.codigo, llena.texto).toBe('grupo.tope_alcanzado');
    sinFuga(await cancelar(quien(), ids[0]!), 200, 'cancelar');
    const dos = await Promise.all([una(), una(), una()]);
    expect(dos.filter((r) => r.estado === 201).length).toBeLessThanOrEqual(1);
    expect(await enGrupo()).toBeLessThanOrEqual(100);
  }, 60_000);
});

it('ninguna carrera dejó cruces, grupos a medias ni errores del servidor', async () => {
  await integros();
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)/);
});
