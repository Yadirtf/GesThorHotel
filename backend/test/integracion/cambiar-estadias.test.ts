import { describe, expect, it } from 'vitest';
import { a, cambiar, codigoDe, guardado, otroProceso, subirTarifa, vendida } from './apoyo-cambios';
import { habitaciones, hotelNuevo, s } from './apoyo-habitaciones';
import { cancelar, dia, hotel, libres, otraInstancia, pedido, tipoCon } from './apoyo-reservas';

/** Mover y cambiar fechas (#85): precios que se conservan, a dónde se puede y carreras. */
describe('mover', () => {
  it('suelta la de antes, ocupa la nueva y conserva las noches como se vendieron', async () => {
    const { tipoId, ids } = await tipoCon(2);
    const id = await vendida(tipoId, ids[0]!);
    const antes = await guardado(id);
    await subirTarifa(tipoId);
    expect(codigoDe(await cambiar.ejecutar(hotel.centro, a(id, ids[1]!)))).toBe('ok');
    expect(await guardado(id)).toEqual({ ...antes, habitacion: ids[1], version: 2, eventos: 1 });
    expect(await libres(tipoId)).toBe(1);
    // La que soltó se puede volver a vender, ya a la tarifa nueva.
    const venta = { ...pedido(tipoId), habitacionId: ids[0]!, totalVisto: '300000.00' };
    expect(codigoDe(await otraInstancia.ejecutar(hotel.centro, venta))).toBe('ok');
  });

  it('correr las fechas guarda y quita justo las noches que cambian', async () => {
    const { tipoId, ids } = await tipoCon(1);
    const id = await vendida(tipoId, ids[0]!, 10, 13);
    await subirTarifa(tipoId);
    const vista = await cambiar.cotizar(hotel.centro, id, a(id, ids[0]!, 11, 14));
    expect(vista.ok && vista.valor.total.aTexto()).toBe('390000.00');
    const r = await cambiar.ejecutar(hotel.centro, {
      ...a(id, ids[0]!, 11, 14),
      totalVisto: '390000.00',
    });
    expect(r.ok && r.valor.total.aTexto()).toBe('390000.00');
    expect((await guardado(id))?.noches).toEqual([
      `${dia(11)} 120000.00`,
      `${dia(12)} 120000.00`,
      `${dia(13)} 150000.00`,
    ]);
  });

  it('no a una ocupada, inactiva ni de otra sede o empresa', async () => {
    const { tipoId, ids } = await tipoCon(3);
    const id = await vendida(tipoId, ids[0]!);
    await vendida(tipoId, ids[1]!, 11, 13);
    await habitaciones.cambiarEstado(hotel.centro, ids[2]!, 'inactiva');
    const otro = await hotelNuevo();
    const enPlaya = await tipoCon(1, hotel.playa);
    const ajena = await tipoCon(1, otro.centro);
    const destinos = [ids[1]!, ids[2]!, enPlaya.ids[0]!, ajena.ids[0]!];
    const codigos: string[] = [];
    for (const destino of destinos) {
      codigos.push(codigoDe(await cambiar.ejecutar(hotel.centro, a(id, destino))));
    }
    const noDisponible = 'reserva.habitacion_no_disponible';
    expect(codigos).toEqual([
      'reserva.habitacion_ocupada',
      noDisponible,
      noDisponible,
      noDisponible,
    ]);
    for (const quien of [otro.centro, hotel.playa]) {
      expect(codigoDe(await cambiar.ejecutar(quien, a(id, ids[1]!)))).toBe('reserva.no_encontrada');
      expect(codigoDe(await cambiar.cotizar(quien, id, a(id, ids[1]!)))).toBe(
        'reserva.no_encontrada',
      );
    }
    expect(await guardado(id)).toMatchObject({ habitacion: ids[0], version: 1, eventos: 0 });
  });
});

describe('a la vez', () => {
  it('dos la mueven a sitios distintos: gana uno y el otro se entera', async () => {
    const { tipoId, ids } = await tipoCon(3);
    const id = await vendida(tipoId, ids[0]!);
    const r = await Promise.all([
      cambiar.ejecutar(hotel.centro, a(id, ids[1]!)),
      otroProceso.ejecutar(hotel.centro, a(id, ids[2]!)),
    ]);
    expect(r.map(codigoDe).sort()).toEqual(['ok', 'reserva.cambio_entretanto']);
    expect(await guardado(id)).toMatchObject({ version: 2, eventos: 1 });
  });

  it('el mismo cambio repetido diez veces se hace una', async () => {
    const { tipoId, ids } = await tipoCon(2);
    const id = await vendida(tipoId, ids[0]!);
    const r = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        (i % 2 ? cambiar : otroProceso).ejecutar(hotel.centro, a(id, ids[1]!)),
      ),
    );
    expect(new Set(r.map(codigoDe))).toEqual(new Set(['ok']));
    expect(await guardado(id)).toMatchObject({ version: 2, eventos: 1 });
  });

  it('mover a la última libre y venderla a la vez: solo una la obtiene', async () => {
    const { tipoId, ids } = await tipoCon(2);
    for (let i = 0; i < 5; i += 1) {
      const id = await vendida(tipoId, ids[0]!);
      const venta = { ...pedido(tipoId), habitacionId: ids[1]! };
      const [m, v] = await Promise.all([
        cambiar.ejecutar(hotel.centro, a(id, ids[1]!)),
        otraInstancia.ejecutar(hotel.centro, venta),
      ]);
      expect([m.ok, v.ok].filter(Boolean)).toHaveLength(1);
      for (const reservaId of [id, ...(v.ok ? [venta.reservaId] : [])]) {
        await cancelar.ejecutar(hotel.centro, {
          ...{ reservaId, motivo: 'huesped', penalidadVista: '0.00' },
        });
      }
    }
  });

  it('mover y desactivar la habitación a la vez: nunca queda inactiva y ocupada', async () => {
    const { tipoId, ids } = await tipoCon(2);
    const id = await vendida(tipoId, ids[0]!);
    const [m, d] = await Promise.all([
      cambiar.ejecutar(hotel.centro, a(id, ids[1]!)),
      habitaciones.cambiarEstado(hotel.centro, ids[1]!, 'inactiva'),
    ]);
    expect([m.ok, d.ok].filter(Boolean)).toHaveLength(1);
  });

  it('mover mientras le cambian el tipo a la habitación: espera y la encuentra', async () => {
    const { tipoId, ids } = await tipoCon(2);
    const otro = await tipoCon(1);
    const id = await vendida(tipoId, ids[0]!);
    const editor = await s.admin.pool.connect();
    try {
      await editor.query('BEGIN');
      const TIPO = 'UPDATE habitaciones SET tipo_id = $2 WHERE id = $1';
      await editor.query(TIPO, [ids[1], otro.tipoId]);
      const moviendo = cambiar.ejecutar(hotel.centro, a(id, ids[1]!));
      await new Promise((listo) => setTimeout(listo, 300));
      await editor.query('COMMIT');
      expect(codigoDe(await moviendo)).toBe('ok');
    } finally {
      editor.release();
    }
  });

  it('mover y cancelar a la vez: queda cancelada y sus noches libres', async () => {
    const { tipoId, ids } = await tipoCon(2);
    for (let i = 0; i < 5; i += 1) {
      const id = await vendida(tipoId, ids[0]!);
      const [m, c] = await Promise.all([
        cambiar.ejecutar(hotel.centro, a(id, ids[1]!)),
        cancelar.ejecutar(hotel.centro, {
          ...{ reservaId: id, motivo: 'huesped', penalidadVista: '0.00' },
        }),
      ]);
      expect(codigoDe(c)).toBe('ok');
      expect(['ok', 'reserva.ya_cancelada']).toContain(codigoDe(m));
      expect(await libres(tipoId)).toBe(2);
    }
  });
});
