import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { dia, sinFuga } from './apoyo-disponibilidad';
import { consultar, estados, HABITACIONES, registroDesde, TIPOS } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import {
  choque,
  despedir,
  type Empleado,
  enVenta,
  pedido,
  recepcionistas,
  reservar,
  RESERVAS,
  vendida,
} from './apoyo-reservas';
import { como, restaurarHoteles, SEDES } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Cancelar a la vez que otro cancela, vende o apaga (#95): una sola cancelación y nunca dos ventas por noche. */
const { hotelA, hotelB } = inject('entorno');
const playaId = hotelA.sedeSinRol;
const marca = registroDesde().length;
let dueno: Llamar;
let personal: Empleado[];
let enPlaya: Empleado[];
let turno = 0;

usarIpsDesde(115);
/** Lo cancelado apunta a su reserva y la estadía a lo cancelado: se van antes de restaurar los hoteles. */
const limpiar = async (): Promise<void> => {
  const empresas = [[hotelA.empresaId, hotelB.empresaId]];
  await consultar('DELETE FROM estadias WHERE empresa_id = ANY($1)', empresas);
  await consultar('DELETE FROM cancelaciones WHERE empresa_id = ANY($1)', empresas);
  await restaurarHoteles();
};
beforeAll(async () => {
  await limpiar();
  dueno = await como('dueno');
  personal = await recepcionistas(12);
  enPlaya = await recepcionistas(4, 'hotelA', playaId);
});
afterAll(async () => {
  await despedir();
  await limpiar();
});

/** Rota las cuentas: cancelar admite 10 por minuto a cada una. */
const alguien = (quienes = personal): Llamar => quienes[(turno += 1) % quienes.length]!.llamar;
const cancelar = (id: string, motivo = 'huesped', llamar = alguien()) =>
  llamar('POST', `${RESERVAS}/${id}/cancelacion`, { motivo, penalidadVista: '0.00' });
const veces = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
/** Cuántas filas de cancelación, estadías sueltas y eventos dejó una reserva. */
const rastro = async (id: string) =>
  (
    await consultar<{ n: number[] }>(
      `SELECT ARRAY[(SELECT count(*) FROM cancelaciones WHERE reserva_id = $1),
                    (SELECT count(*) FROM estadias WHERE liberada_por = $1),
                    (SELECT count(*) FROM plataforma.outbox WHERE carga->>'reservaId' = $1::text
                        AND tipo IN ('reservas.reserva-cancelada', 'reservas.no-show-marcado'))]::int[] AS n`,
      [id],
    )
  )[0]!.n;
/** Pares de estadías en pie de una habitación que comparten noches. Siempre 0. */
const cruces = async () =>
  (
    await consultar(
      `SELECT 1 FROM estadias a JOIN estadias b ON a.empresa_id = b.empresa_id AND a.habitacion_id = b.habitacion_id
          AND a.id < b.id AND a.entrada < b.salida AND b.entrada < a.salida
        WHERE a.liberada_por IS NULL AND b.liberada_por IS NULL`,
      [],
    )
  ).length;

describe('dos cancelaciones a la vez', () => {
  it('doce iguales: todas reciben lo mismo y queda una sola', async () => {
    const { tipoId } = await enVenta(dueno, 1);
    const { p } = await vendida(alguien(), tipoId);
    const rs = await Promise.all(veces(12, () => cancelar(p.reservaId)));
    expect(estados(rs)).toEqual({ 200: 12 });
    for (const r of rs) expect(r.json).toEqual(rs[0]!.json);
    expect(await rastro(p.reservaId)).toEqual([1, 1, 1]);
  });

  it('con distinto motivo: gana uno, el otro 409, y lo guardado es lo que se respondió', async () => {
    const { tipoId } = await enVenta(dueno, 6);
    for (let i = 0; i < 6; i += 1) {
      const { p } = await vendida(alguien(), tipoId);
      const motivos = ['huesped', 'hotel', 'huesped', 'hotel'];
      const rs = await Promise.all(motivos.map((m) => cancelar(p.reservaId, m)));
      expect(estados(rs)).toEqual({ 200: 2, 409: 2 });
      const buenas = rs.filter((r) => r.estado === 200);
      expect(buenas[0]!.json).toEqual(buenas[1]!.json);
      for (const r of rs.filter((x) => x.estado === 409)) choque(r, 'reserva.ya_cancelada');
      const [c] = await consultar<{ motivo: string }>(
        'SELECT motivo FROM cancelaciones WHERE reserva_id = $1',
        [p.reservaId],
      );
      expect(buenas[0]!.json?.cancelacion).toEqual({ motivo: c!.motivo, penalidad: '0.00' });
      expect(await rastro(p.reservaId)).toEqual([1, 1, 1]);
    }
  });
});

describe('cancelar y vender la última habitación', () => {
  it('mientras seis la piden: a lo sumo una la obtiene, nunca dos', async () => {
    let revendidas = 0;
    for (let i = 0; i < 12; i += 1) {
      const { tipoId } = await enVenta(dueno, 1);
      const { p } = await vendida(alguien(), tipoId);
      const [cancelada, ...ventas] = await Promise.all([
        cancelar(p.reservaId),
        ...veces(6, (j) => esperar(j * 3).then(() => reservar(alguien(), pedido(tipoId)))),
      ]);
      sinFuga(cancelada, 200, 'cancelar');
      const n = estados(ventas)[201] ?? 0;
      expect(n).toBeLessThanOrEqual(1);
      for (const r of ventas.filter((x) => x.estado !== 201)) choque(r, 'disponibilidad.agotada');
      revendidas += n;
      const ultima = await reservar(alguien(), pedido(tipoId));
      expect(ultima.estado, ultima.texto).toBe(n ? 409 : 201);
      expect(await cruces()).toBe(0);
    }
    expect(revendidas).toBeGreaterThan(0);
  });

  it('cancelar, vender y cancelar otra vez: la noche se vende una vez cada vez', async () => {
    const { tipoId, ids } = await enVenta(dueno, 1);
    for (let i = 0; i < 4; i += 1) {
      const rs = await Promise.all(veces(8, () => reservar(alguien(), pedido(tipoId))));
      expect(estados(rs)).toEqual({ 201: 1, 409: 7 });
      sinFuga(
        await cancelar(rs.find((r) => r.estado === 201)!.json!.reservaId as string),
        200,
        'cancelar',
      );
    }
    const filas = await consultar(
      'SELECT 1 FROM estadias WHERE habitacion_id = $1 AND liberada_por IS NULL',
      [ids[0]],
    );
    expect(filas).toEqual([]);
  });

  it('el reintento de reservar una cancelada la devuelve cancelada: no la vende ni la revive', async () => {
    const { tipoId } = await enVenta(dueno, 1);
    const { p } = await vendida(alguien(), tipoId);
    const [, ...rs] = await Promise.all([
      cancelar(p.reservaId),
      ...veces(5, () => reservar(alguien(), p)),
    ]);
    for (const r of rs) sinFuga(r, 201, 'reintento');
    const despues = await reservar(alguien(), p);
    expect(despues.json).toMatchObject({
      reservaId: p.reservaId,
      cancelacion: { motivo: 'huesped' },
      cancelable: [],
    });
    sinFuga(await reservar(alguien(), pedido(tipoId)), 201, 'la noche quedó libre');
    // Cancelar otra vez la vieja no suelta la noche de la nueva.
    sinFuga(await cancelar(p.reservaId), 200, 'repetida');
    choque(await reservar(alguien(), pedido(tipoId)), 'disponibilidad.agotada');
  });
});

describe('cancelar y apagar', () => {
  it('la habitación: solo se apaga sin noches en pie; con historia no se elimina ni da un 500', async () => {
    const { tipoId, ids } = await enVenta(dueno, 1);
    const { p } = await vendida(alguien(), tipoId, { entrada: dia(40), salida: dia(42) });
    choque(await dueno('POST', `${HABITACIONES}/${ids[0]}/desactivar`), 'habitacion.con_reservas');
    sinFuga(await cancelar(p.reservaId), 200, 'cancelar');
    sinFuga(await dueno('DELETE', `${HABITACIONES}/${ids[0]}`), 409, 'eliminar habitación');
    sinFuga(await dueno('DELETE', `${TIPOS}/${tipoId}`), 409, 'eliminar tipo');
    sinFuga(await dueno('POST', `${HABITACIONES}/${ids[0]}/desactivar`), 204, 'desactivar');
  });

  it('la sede, mientras se cancela y se vende: nunca queda inactiva con noches en pie', async () => {
    for (let i = 0; i < 8; i += 1) {
      const { tipoId } = await enVenta(await como('dueno', 'hotelA', playaId), 1);
      const { p } = await vendida(alguien(enPlaya), tipoId);
      const [, , apagar] = await Promise.all([
        cancelar(p.reservaId, 'huesped', alguien(enPlaya)),
        esperar(i * 2).then(() => reservar(alguien(enPlaya), pedido(tipoId))),
        esperar(i * 4).then(() => dueno('POST', `${SEDES}/${playaId}/desactivar`)),
      ]);
      expect([204, 409], apagar.texto).toContain(apagar.estado);
      const mal = await consultar(
        `SELECT 1 FROM sedes s JOIN estadias e ON e.sede_id = s.id
          WHERE s.id = $1 AND s.estado = 'inactiva' AND e.liberada_por IS NULL`,
        [playaId],
      );
      expect(mal).toEqual([]);
      await limpiar();
    }
  });
});

it('ninguna carrera dejó errores del servidor', () =>
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)/));
