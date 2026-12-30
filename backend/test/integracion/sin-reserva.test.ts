import { randomUUID } from 'node:crypto';
import { expect, describe, it } from 'vitest';
import { sedeVendiblePg } from '../../src/modulos/empresas/infraestructura/sede-vendible-pg';
import { habitacionesVendiblesPg } from '../../src/modulos/habitaciones/infraestructura/habitaciones-vendibles-pg';
import { NombresHuespedesPg } from '../../src/modulos/huespedes/infraestructura/nombres-huespedes-pg';
import { HabitacionesParaHoy } from '../../src/modulos/reservas/aplicacion/habitaciones-para-hoy';
import {
  type PedidoSinReserva,
  RecibirSinReserva,
} from '../../src/modulos/reservas/aplicacion/recibir-sin-reserva';
import { RepositorioLlegadasPg } from '../../src/modulos/reservas/infraestructura/repositorio-llegadas-pg';
import { RepositorioSinReservaPg } from '../../src/modulos/reservas/infraestructura/repositorio-sin-reserva-pg';
import { codigo, hotelNuevo, s } from './apoyo-habitaciones';
import { alojable, deshacer, limpiar, llegar } from './apoyo-llegadas';
import {
  crear,
  dia,
  ejecutor,
  hotel,
  nombrar,
  otroEjecutor,
  pedido,
  precioDeVenta,
  tipoCon,
} from './apoyo-reservas';

/** Llegar sin reserva sobre la base real (#103): gesthor_app con RLS y el turno de la sede. */
const reloj = { ahora: () => new Date() };
/** Hoy a esa hora en Bogotá. */
const aLas = (hora: string, n = 0) => ({ ahora: () => new Date(`${dia(n)}T${hora}:00-05:00`) });
/** Con sus propios turnos, como otro proceso de la API. */
const instancia = (cuando = reloj) =>
  new RecibirSinReserva(
    new RepositorioSinReservaPg(otroEjecutor(), habitacionesVendiblesPg, sedeVendiblePg),
    precioDeVenta,
    new NombresHuespedesPg(ejecutor),
    nombrar,
    cuando,
  );
const recibir = instancia();
const paraHoy = new HabitacionesParaHoy(
  new RepositorioLlegadasPg(otroEjecutor(), habitacionesVendiblesPg),
  reloj,
);

async function libre(limpia = true, en = hotel.centro) {
  const { tipoId, ids } = await tipoCon(1, en);
  const [habitacionId = ''] = ids;
  if (limpia) await limpiar(habitacionId, en);
  const p: PedidoSinReserva = { ...pedido(tipoId, 0, 2), habitacionId, llegadaId: randomUUID() };
  return p;
}
/** Lo que quedó escrito de ese pedido, en todas las tablas. */
async function rastro({ reservaId }: PedidoSinReserva) {
  const { rows } = await s.admin.pool.query<{ n: number }>(
    `SELECT (SELECT count(*) FROM reservas WHERE id = $1)
          + (SELECT count(*) FROM estadias WHERE reserva_id = $1)
          + (SELECT count(*) FROM noches_reserva WHERE reserva_id = $1)
          + (SELECT count(*) FROM llegadas WHERE reserva_id = $1)
          + (SELECT count(*) FROM plataforma.outbox WHERE carga ->> 'reservaId' = $1::text) AS n`,
    [reservaId],
  );
  return Number(rows[0]?.n);
}

describe('en un paso', () => {
  it('queda la reserva con su llegada, y repetirlo devuelve la misma', async () => {
    const p = await libre();
    const r = await recibir.ejecutar(hotel.centro, p);
    expect(r.ok && r.valor.llegada).toMatchObject({ llegadaId: p.llegadaId, primeraNoche: dia(0) });
    const quedo = await rastro(p);
    expect(quedo).toBeGreaterThanOrEqual(5);
    const otra = await recibir.ejecutar(hotel.centro, p);
    expect(otra.ok && otra.valor.numero).toBe(r.ok && r.valor.numero);
    expect(await rastro(p)).toBe(quedo);
    expect(codigo(await deshacer(p.reservaId, p.llegadaId))).toBe('ok');
    expect(codigo(await recibir.ejecutar(hotel.centro, p))).toBe('llegada.deshecha');
  });

  it('si no está limpia, no queda nada y el número siguiente no se salta', async () => {
    const p = await libre(false);
    expect(codigo(await recibir.ejecutar(hotel.centro, p))).toBe('llegada.habitacion_no_lista');
    expect(await rastro(p)).toBe(0);
    await limpiar(p.habitacionId);
    expect(codigo(await recibir.ejecutar(hotel.centro, p))).toBe('ok');
  });

  it('un check-in con el id de otro deshace también la venta', async () => {
    const [una, otra] = [await libre(), await libre()];
    expect(codigo(await recibir.ejecutar(hotel.centro, una))).toBe('ok');
    const mismoId = { ...otra, llegadaId: una.llegadaId };
    expect(codigo(await recibir.ejecutar(hotel.centro, mismoId))).toBe('llegada.id_en_uso');
    expect(await rastro(otra)).toBe(0);
    // En otra sede del hotel no se ve: lo dice la base.
    const enPlaya = { ...(await libre(true, hotel.playa)), llegadaId: una.llegadaId };
    expect(codigo(await recibir.ejecutar(hotel.playa, enPlaya))).toBe('llegada.id_en_uso');
    expect(await rastro(enPlaya)).toBe(0);
  });

  it('otro hotel no la entrega', async () => {
    const p = await libre();
    const otro = await hotelNuevo();
    expect((await recibir.ejecutar(otro.centro, p)).ok).toBe(false);
    expect(await rastro(p)).toBe(0);
  });
});

describe('a la vez', () => {
  it('dos por la misma habitación, o contra una venta: solo una', async () => {
    const p = await libre();
    const otro = { ...p, reservaId: randomUUID(), llegadaId: randomUUID() };
    const venta = { ...pedido(p.tipoId, 0, 2), habitacionId: p.habitacionId };
    const codigos = [
      ...(await Promise.all([
        recibir.ejecutar(hotel.centro, p),
        instancia().ejecutar(hotel.centro, otro),
        crear.ejecutar(hotel.centro, venta),
      ])),
    ].map(codigo);
    expect(codigos.filter((c) => c === 'ok')).toHaveLength(1);
  });

  it('el mismo pedido dos veces es una sola reserva', async () => {
    const p = await libre();
    const codigos = await Promise.all([
      recibir.ejecutar(hotel.centro, p),
      instancia().ejecutar(hotel.centro, p),
    ]);
    expect(codigos.map(codigo)).toEqual(['ok', 'ok']);
  });
});

it('ofrece las libres y dice cuáles están listas', async () => {
  const p = await libre();
  const sucia = await libre(false);
  const { habitacionId: ocupada } = await alojable(1, 3);
  const r = await paraHoy.ejecutar(hotel.centro, {
    entrada: p.entrada,
    salida: p.salida,
    personas: 1,
  });
  const lista = new Map(r.ok ? r.valor.map((h) => [h.habitacionId, h.lista]) : []);
  expect(lista.get(p.habitacionId)).toBe(true);
  expect(lista.get(sucia.habitacionId)).toBe(false);
  expect(lista.has(ocupada)).toBe(false);
});

describe('si hay alguien adentro', () => {
  const buscarA = async (hora: string, entrada: number, salida: number, id: string, n = 0) => {
    const r = await new HabitacionesParaHoy(
      new RepositorioLlegadasPg(ejecutor, habitacionesVendiblesPg),
      aLas(hora, n),
    ).ejecutar(hotel.centro, { entrada: dia(entrada), salida: dia(salida), personas: 1 });
    return r.ok && r.valor.find((h) => h.habitacionId === id);
  };

  it('avisa hasta el check-out del que ya debía salir, y no impide entregarla', async () => {
    const { id, habitacionId } = await alojable(-1, 0);
    // Limpia de hoy, también si la prueba corre de madrugada: lo que se mira es a las tres de la tarde.
    await s.admin.pool.query(
      `SET session_replication_role = replica;
       UPDATE estados_habitacion SET marcada_en = '${dia(0)}T06:00:00-05:00' WHERE habitacion_id = '${habitacionId}';
       SET session_replication_role = DEFAULT`,
    );
    const estaba = { habitacionId, lista: true };
    expect(await buscarA('15:00', 0, 1, habitacionId)).toMatchObject({
      ...estaba,
      porSalir: false,
    });
    expect(codigo(await llegar(id, { yaEstaba: true }))).toBe('ok');
    expect(await buscarA('15:00', 0, 1, habitacionId)).toMatchObject({ ...estaba, porSalir: true });
    for (const [hora, entrada, n] of [
      ['23:50', 1, 1],
      ['00:10', 1, 2],
      ['15:00', 7, 7],
    ] as const) {
      const vista = await buscarA(hora, entrada, entrada + 2, habitacionId, n);
      expect(vista, hora).toMatchObject({ porSalir: true });
    }
    const vista = await buscarA('15:00', 0, 2, habitacionId);
    if (!vista) throw new Error('No la ofreció');
    const p = { ...pedido(vista.tipoId, 0, 2), habitacionId, llegadaId: randomUUID() };
    expect(codigo(await recibir.ejecutar(hotel.centro, p))).toBe('ok');
  });

  it('de madrugada, uno por la noche de hoy y otro por la de ayer: solo el primero', async () => {
    const deHoy = await libre();
    const ayer = { entrada: dia(-1), salida: dia(0) };
    const deAyer = {
      ...{ ...deHoy, ...ayer, totalVisto: pedido(deHoy.tipoId, -1, 0).totalVisto },
      ...{ reservaId: randomUUID(), llegadaId: randomUUID() },
    };
    const a = instancia(aLas('02:00'));
    expect(await buscarA('02:00', -1, 0, deHoy.habitacionId)).toBeTruthy();
    expect(codigo(await a.ejecutar(hotel.centro, deHoy))).toBe('ok');
    expect(await buscarA('03:00', -1, 0, deHoy.habitacionId)).toBeUndefined();
    const b = instancia(aLas('03:00'));
    expect(codigo(await b.ejecutar(hotel.centro, deAyer))).toBe('llegada.habitacion_no_lista');
    expect(await rastro(deAyer)).toBe(0);
  });
});
