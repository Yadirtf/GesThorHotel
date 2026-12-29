import { Dinero } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import type { PedidoDeReserva } from '../../../src/modulos/reservas/aplicacion/crear-reserva';
import { ANA, quien, RETIRADO, sedeEnMemoria, uuid } from './reservas-en-memoria';

let siguiente = 1000;
const pedido = (cambios: Partial<PedidoDeReserva> = {}): PedidoDeReserva => ({
  reservaId: uuid((siguiente += 1)),
  tipoId: uuid(1),
  entrada: '2027-01-10',
  salida: '2027-01-12',
  personas: 2,
  huespedId: ANA,
  planId: null,
  companiaId: null,
  habitacionId: null,
  totalVisto: '360000.00',
  ...cambios,
});
type Sede = ReturnType<typeof sedeEnMemoria>;
const codigo = async (sede: Sede, p: PedidoDeReserva) => {
  const r = await sede.crear.ejecutar(quien, p);
  return r.ok ? r.valor.numero : r.error.codigo;
};
const subir = (sede: Sede) => {
  sede.tarifas.base[0] = {
    tipoId: uuid(1),
    precio: Dinero.dePesos(200_000n),
    porPersonas: null,
  };
};

describe('crear una reserva', () => {
  it('devuelve número, nombres y total, y deja el evento sin nombres', async () => {
    const sede = sedeEnMemoria();
    const p = pedido();
    const r = await sede.crear.ejecutar(quien, p);
    expect(r.ok && { ...r.valor, total: r.valor.total.aTexto() }).toEqual({
      reservaId: p.reservaId,
      numero: 1001,
      entrada: '2027-01-10',
      salida: '2027-01-12',
      personas: 2,
      tipo: 'Doble',
      huesped: 'Ana Pérez',
      total: '360000.00',
      plan: null,
      compania: null,
      grupo: null,
      cancelacion: null,
      llegada: null,
      cierre: null,
      cancelable: ['huesped', 'hotel'],
    });
    expect(sede.eventos).toHaveLength(1);
    expect(sede.eventos[0]).toMatchObject({
      tipo: 'reservas.reserva-creada',
      carga: { numero: 1001, habitacionId: uuid(101), huespedId: ANA, politica: 1 },
    });
    expect(JSON.stringify(sede.eventos[0])).not.toContain('Pérez');
  });

  it('vende por número de habitación hasta agotar; el día de salida se vende a otro', async () => {
    const sede = sedeEnMemoria();
    expect(await codigo(sede, pedido())).toBe(1001);
    expect(await codigo(sede, pedido({ huespedId: null }))).toBe(1002);
    expect(await codigo(sede, pedido())).toBe('disponibilidad.agotada');
    expect(await codigo(sede, pedido({ entrada: '2027-01-12', salida: '2027-01-14' }))).toBe(1003);
    expect(sede.ocupaciones.map((o) => o.habitacionId)).toEqual([uuid(101), uuid(102), uuid(101)]);
  });

  it('si el precio que se dijo ya no es ese, no se guarda nada: ni más caro ni más barato', async () => {
    const sede = sedeEnMemoria();
    for (const totalVisto of ['359999.00', '400000.00', '0.00', '360000.01']) {
      expect(await codigo(sede, pedido({ totalVisto }))).toBe('reserva.precio_cambio');
    }
    expect([sede.reservas, sede.eventos]).toEqual([[], []]);
  });

  it('un reintento recibe la reserva hecha aunque entretanto cambie el precio, la sede o el cupo', async () => {
    const sede = sedeEnMemoria([
      { tipoId: uuid(1), nombre: 'Doble', capacidad: 2, habitaciones: [uuid(101)] },
    ]);
    const p = pedido();
    expect(await codigo(sede, p)).toBe(1001);
    subir(sede);
    sede.estado.sedeActiva = false;
    expect(await codigo(sede, p)).toBe(1001);
    // Volvió el internet cuando esa noche ya pasó: la venta existe igual.
    sede.estado.ahora = '2027-02-01T15:00:00Z';
    expect(await codigo(sede, p)).toBe(1001);
    expect([sede.reservas.length, sede.eventos.length]).toEqual([1, 1]);
  });

  it('el mismo id con otro dato no es un reintento', async () => {
    const sede = sedeEnMemoria();
    const p = pedido();
    await codigo(sede, p);
    for (const cambio of [
      { tipoId: uuid(2) },
      { personas: 1 },
      { huespedId: null },
      { salida: '2027-01-13' },
      { entrada: '2027-01-09' },
      { totalVisto: '1.00' },
    ]) {
      expect(await codigo(sede, { ...p, ...cambio })).toBe('reserva.id_en_uso');
    }
  });

  it('dice por qué no se puede, sin escribir', async () => {
    const sede = sedeEnMemoria();
    for (const [cambio, esperado] of [
      [{ tipoId: uuid(9) }, 'disponibilidad.agotada'],
      [{ personas: 3 }, 'estadia.no_caben'],
      [{ tipoId: uuid(3) }, 'estadia.sin_precio'],
      [{ huespedId: RETIRADO }, 'reserva.huesped_no_disponible'],
      [{ huespedId: uuid(999) }, 'reserva.huesped_no_disponible'],
      [{ salida: '2027-01-10' }, 'disponibilidad.fechas_invalidas'],
      [{ entrada: '2026-12-20' }, 'disponibilidad.entrada_pasada'],
    ] as const) {
      expect(await codigo(sede, pedido(cambio))).toBe(esperado);
    }
    sede.estado.sedeActiva = false;
    expect(await codigo(sede, pedido())).toBe('reserva.sede_inactiva');
    expect(sede.reservas).toEqual([]);
  });

  it('quien llega pasada la medianoche ocupa la noche de ayer', async () => {
    const sede = sedeEnMemoria(undefined, '2026-12-23T06:00:00Z');
    const p = pedido({ entrada: '2026-12-22', salida: '2026-12-23', totalVisto: '180000.00' });
    expect(await codigo(sede, p)).toBe(1001);
  });
});

describe('últimas reservas', () => {
  it('quien retiró su permiso deja de verse con su nombre al día siguiente de salir', async () => {
    const sede = sedeEnMemoria();
    await codigo(sede, pedido({ huespedId: null }));
    sede.reservas[0] = { ...sede.reservas[0]!, huespedId: RETIRADO };
    for (const [ahora, huesped] of [
      ['2027-01-12T15:00:00Z', 'Luis'],
      ['2027-01-13T15:00:00Z', null],
    ] as const) {
      sede.estado.ahora = ahora;
      expect((await sede.ultimas.ejecutar(quien, null)).reservas[0]?.huesped).toBe(huesped);
    }
  });

  it('la recién creada va primero, de 20 en 20, sin saltos', async () => {
    const sede = sedeEnMemoria([
      {
        tipoId: uuid(1),
        nombre: 'Doble',
        capacidad: 2,
        habitaciones: Array.from({ length: 21 }, (_, i) => uuid(500 + i)),
      },
    ]);
    for (let i = 0; i < 21; i += 1) await codigo(sede, pedido());
    const primera = await sede.ultimas.ejecutar(quien, null);
    expect(primera.reservas.map((r) => r.numero)).toEqual(
      Array.from({ length: 20 }, (_, i) => 1021 - i),
    );
    const segunda = await sede.ultimas.ejecutar(quien, primera.siguiente);
    expect(segunda.reservas.map((r) => r.numero)).toEqual([1001]);
    expect(segunda.siguiente).toBeNull();
  });

  it('la habitación elegida en el calendario es la que se reserva, o ninguna (#85)', async () => {
    const sede = sedeEnMemoria();
    const elegida = { habitacionId: uuid(102) };
    const primera = { reservaId: uuid(7001), ...elegida };
    expect(await codigo(sede, pedido(primera))).toBe(1001);
    // Repetir el mismo pedido la devuelve; con otra habitación, no se dice que sí.
    expect(await codigo(sede, pedido(primera))).toBe(1001);
    const otra = pedido({ ...primera, habitacionId: uuid(101) });
    expect(await codigo(sede, otra)).toBe('reserva.id_en_uso');
    expect(sede.ocupaciones[0]?.habitacionId).toBe(uuid(102));
    // Queda la 101, pero no es la que se dijo.
    expect(await codigo(sede, pedido(elegida))).toBe('reserva.habitacion_ocupada');
    // De otro tipo, de otra sede o inventada: lo mismo.
    expect(await codigo(sede, pedido({ habitacionId: uuid(201) }))).toBe(
      'reserva.habitacion_ocupada',
    );
    expect(await codigo(sede, pedido())).toBe(1002);
  });
});
