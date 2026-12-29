import { describe, expect, it } from 'vitest';
import { ConsultarFolio } from '../../src/modulos/folios/aplicacion/consultar-folio';
import {
  adentro,
  dos,
  estancia,
  pasoUnDia,
  limpieza,
  pasar,
  preparar,
  tramo,
  uno,
} from './apoyo-cambio-habitacion';
import { foliosPg } from './apoyo-folios';
import { codigo, hotelNuevo } from './apoyo-habitaciones';
import { filas } from './apoyo-huespedes';
import { limpiar } from './apoyo-llegadas';
import { crear, dia, ejecutor, hotel, pedido } from './apoyo-reservas';
import { estadoDe } from './apoyo-salidas';

const folio = new ConsultarFolio(foliosPg(ejecutor), { ahora: () => new Date() });
const cuentaDe = async (reservaId: string) => {
  const r = await folio.ejecutar(hotel.centro, reservaId, false);
  return r.ok ? r.valor.subcuentas.map((c) => c.saldo.aTexto()) : r.error.codigo;
};
const tipoDe = async (habitacionId: string) =>
  (
    await filas<{ id: string }>('SELECT tipo_id AS id FROM habitaciones WHERE id = $1', [
      habitacionId,
    ])
  )[0]!.id;
const vender = async (habitacionId: string, desde: number, hasta: number) => {
  const p = { ...pedido(await tipoDe(habitacionId), desde, hasta), habitacionId };
  return codigo(await crear.ejecutar(hotel.centro, p));
};

describe('cambiar de habitación', () => {
  it('pasa desde hoy, anota donde durmió, la deja sucia y no mueve la cuenta', async () => {
    const { id, a, b } = await adentro();
    const antes = await cuentaDe(id);
    expect(await pasar(id, b)).toBe('ok');
    expect(await pasar(id, b)).toBe('ok');
    expect(await estancia(id)).toEqual({
      habitacion: b,
      desde: dia(0),
      dejadas: [tramo(a, -1, 0)],
    });
    expect(await cuentaDe(id)).toEqual(antes);
    expect(await estadoDe(a)).toBe('sucia');
    const avisos = await filas(
      `SELECT 1 FROM plataforma.outbox WHERE tipo = 'reservas.habitacion-cambiada' AND carga ->> 'reservaId' = $1`,
      [id],
    );
    expect(avisos).toHaveLength(1);
  });

  it('la que deja se vende desde hoy y la nueva deja de venderse', async () => {
    const { id, a, b } = await adentro();
    expect(await vender(a, 0, 1)).toBe('reserva.habitacion_ocupada');
    expect(await pasar(id, b)).toBe('ok');
    expect(await vender(a, 0, 1)).toBe('ok');
    expect(await vender(b, 1, 2)).toBe('reserva.habitacion_ocupada');
    expect(await vender(b, 2, 3)).toBe('ok');
  });

  it('a donde alguien durmió anoche y ya se fue', async () => {
    const { id, b } = await adentro(-1, 2, 0);
    const otro = await adentro(-1, 2);
    // El otro deja la suya hoy; se limpia y pasa este.
    expect(await pasar(otro.id, otro.b)).toBe('ok');
    expect(await pasar(id, otro.a)).toBe('llegada.habitacion_no_lista');
    await limpiar(otro.a);
    expect(await pasar(id, otro.a)).toBe('ok');
    expect(await estancia(id)).toMatchObject({ habitacion: otro.a, desde: dia(0) });
    expect(b).not.toBe(otro.a);
  });

  it('quien entró hoy no deja noches atrás, y dos veces el mismo día la del medio no se anota', async () => {
    const hoy = await adentro(0, 2);
    expect(await pasar(hoy.id, hoy.b)).toBe('ok');
    expect(await estancia(hoy.id)).toEqual({ habitacion: hoy.b, desde: null, dejadas: null });
    const { id, a, b, c } = await adentro(-1, 2, 2);
    expect(await pasar(id, b)).toBe('ok');
    expect(await pasar(id, c, 3)).toBe('ok');
    expect(await estancia(id)).toEqual({
      habitacion: c,
      desde: dia(0),
      dejadas: [tramo(a, -1, 0)],
    });
    expect(await estadoDe(b)).toBe('sucia');
    await limpiar(a);
    expect(await pasar(id, a, 4)).toBe('ok');
    expect(await estancia(id)).toMatchObject({ habitacion: a, dejadas: [tramo(a, -1, 0)] });
  });

  it('dos cambios en días distintos dejan dos tramos seguidos', async () => {
    const { id, a, b, c } = await adentro(-1, 3, 2);
    expect(await pasar(id, b)).toBe('ok');
    await pasoUnDia(id);
    expect(await pasar(id, c, 3)).toBe('ok');
    expect(await estancia(id)).toEqual({
      ...{ habitacion: c, desde: dia(0) },
      dejadas: [tramo(a, -2, -1), tramo(b, -1, 0)],
    });
  });

  it('limpieza ve que la dejaron hoy y que en la nueva nadie durmió anoche', async () => {
    const { id, a, b } = await adentro();
    expect(await pasar(id, b)).toBe('ok');
    const hoy = await limpieza();
    expect(hoy.get(a)).toEqual({ situacion: 'sale', yaSalio: true });
    expect(hoy.has(b)).toBe(false);
    const manana = await limpieza(1);
    expect(manana.has(a)).toBe(false);
    expect(manana.get(b)).toEqual({ situacion: 'sigue', yaSalio: false });
  });

  it('desde otra sede u otro hotel no existe', async () => {
    const { id, b } = await adentro();
    const otro = await hotelNuevo();
    for (const quien of [otro.centro, hotel.playa]) {
      expect(await pasar(id, b, 2, uno, quien)).toBe('reserva.no_encontrada');
      const vista = await preparar.ejecutar(quien, id, false);
      expect(codigo(vista)).toBe('reserva.no_encontrada');
    }
    const ajena = await adentro(-1, 2, 1, otro.centro);
    expect(await pasar(id, ajena.b)).toBe('reserva.habitacion_no_disponible');
    expect(await estancia(id)).toMatchObject({ desde: null, dejadas: null });
  });

  it('ofrece las libres, sin la suya', async () => {
    const { id, a, b, c } = await adentro();
    const r = await preparar.ejecutar(hotel.centro, id, false);
    if (!r.ok) throw new Error(r.error.codigo);
    expect(r.valor).toMatchObject({ version: 2, habitacion: { habitacionId: a } });
    const listas = new Map(r.valor.libres.map((h) => [h.habitacionId, h.lista]));
    expect([listas.get(a), listas.get(b), listas.get(c)]).toEqual([undefined, true, false]);
  });
});

describe('a la vez', () => {
  it('dos a la misma habitación, o contra una venta: solo una', async () => {
    const [x, y] = [await adentro(), await adentro()];
    const p = { ...pedido(await tipoDe(x.b), 0, 2), habitacionId: x.b };
    const codigos = await Promise.all([
      pasar(x.id, x.b),
      pasar(y.id, x.b, 2, dos),
      crear.ejecutar(hotel.centro, p).then(codigo),
    ]);
    expect(codigos.filter((c) => c === 'ok')).toHaveLength(1);
  });

  it('dos que se cambian entre sí no se esperan una a la otra', async () => {
    const [x, y] = [await adentro(), await adentro()];
    const codigos = await Promise.all([pasar(x.id, y.a), pasar(y.id, x.a, 2, dos)]);
    expect(codigos).toEqual(['reserva.habitacion_ocupada', 'reserva.habitacion_ocupada']);
  });

  it('el mismo pedido desde dos equipos es un solo cambio', async () => {
    const { id, b, a } = await adentro();
    expect(await Promise.all([pasar(id, b), pasar(id, b, 2, dos)])).toEqual(['ok', 'ok']);
    expect((await estancia(id))?.dejadas).toEqual([tramo(a, -1, 0)]);
  });
});
