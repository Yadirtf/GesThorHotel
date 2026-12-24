import { beforeEach, describe, expect, it } from 'vitest';
import type { PedidoDeCancelacion } from '../../../src/modulos/reservas/aplicacion/cancelar-reserva';
import { ANA, quien, RETIRADO, sedeEnMemoria, uuid } from './reservas-en-memoria';

/** Cancelar en memoria (#95): entrada el 10 de enero, gratis hasta el 9 a las 3 p. m. de Colombia. */
const ID = uuid(1);
let sede: ReturnType<typeof sedeEnMemoria>;
beforeEach(async () => {
  sede = sedeEnMemoria();
  const r = await sede.crear.ejecutar(quien, {
    ...{ reservaId: ID, tipoId: uuid(1), entrada: '2027-01-10', salida: '2027-01-12' },
    ...{
      personas: 2,
      huespedId: ANA,
      planId: null,
      companiaId: null,
      habitacionId: null,
      totalVisto: '360000.00',
    },
  });
  expect(r.ok).toBe(true);
});
const cancelar = async (cambios: Partial<PedidoDeCancelacion> = {}) => {
  const r = await sede.cancelar.ejecutar(quien, {
    ...{ reservaId: ID, motivo: 'huesped', penalidadVista: '0.00' },
    ...cambios,
  });
  return r.ok
    ? { motivo: r.valor.cancelacion?.motivo, penalidad: r.valor.cancelacion?.penalidad.aTexto() }
    : r.error.codigo;
};
const costo = async (id = ID) => {
  const r = await sede.cancelar.consultar(quien, id);
  return r.ok ? r.valor.opciones.map((o) => [o.motivo, o.penalidad.aTexto()]) : r.error.codigo;
};

describe('cancelar una reserva', () => {
  it('a tiempo no cuesta, suelta la habitación y queda en la actividad sin nombres', async () => {
    expect(await costo()).toEqual([
      ['huesped', '0.00'],
      ['hotel', '0.00'],
    ]);
    expect(await cancelar()).toEqual({ motivo: 'huesped', penalidad: '0.00' });
    expect(sede.ocupaciones[0]?.habitacionId).toBe('libre');
    expect(sede.eventos).toHaveLength(2);
    expect(sede.eventos[1]).toMatchObject({
      tipo: 'reservas.reserva-cancelada',
      carga: {
        numero: 1001,
        motivo: 'huesped',
        plazoGratis: { fecha: '2027-01-09', hora: '15:00' },
      },
    });
    expect(JSON.stringify(sede.eventos[1])).not.toContain('Pérez');
    expect(await costo()).toBe('reserva.ya_cancelada');
  });

  it('si el plazo vence mientras hablan, no cancela nada hasta que se diga el valor nuevo', async () => {
    sede.estado.ahora = '2027-01-09T20:01:00Z';
    expect(await cancelar()).toBe('reserva.penalidad_cambio');
    expect(sede.eventos).toHaveLength(1);
    expect(await cancelar({ penalidadVista: '72000.00' })).toEqual({
      motivo: 'huesped',
      penalidad: '72000.00',
    });
  });

  it('repetir el pedido devuelve lo que quedó, aunque ya cueste; con otro motivo, no', async () => {
    await cancelar();
    sede.estado.ahora = '2027-01-10T20:00:00Z';
    expect(await cancelar()).toEqual({ motivo: 'huesped', penalidad: '0.00' });
    expect(await cancelar({ motivo: 'hotel' })).toBe('reserva.ya_cancelada');
    expect(sede.eventos).toHaveLength(2);
  });

  it('no llegó: desde el día siguiente, con su propio hecho', async () => {
    sede.estado.ahora = '2027-01-11T04:59:00Z';
    const noShow = { motivo: 'no-show', penalidadVista: '72000.00' } as const;
    expect(await cancelar(noShow)).toBe('reserva.no_se_puede_cancelar');
    sede.estado.ahora = '2027-01-11T05:00:00Z';
    expect(await cancelar({ penalidadVista: '72000.00' })).toBe('reserva.no_se_puede_cancelar');
    expect(await cancelar(noShow)).toEqual({ motivo: 'no-show', penalidad: '72000.00' });
    expect(sede.eventos[1]?.tipo).toBe('reservas.no-show-marcado');
  });

  it('por el hotel no cuesta, y el dueño puede ver lo que se dejó de cobrar', async () => {
    const porElHotel = { motivo: 'hotel', penalidadVista: '0.00' } as const;
    sede.estado.ahora = '2027-01-11T15:00:00Z';
    expect(await cancelar(porElHotel)).toEqual({ motivo: 'hotel', penalidad: '0.00' });
    const carga = JSON.parse(JSON.stringify(sede.eventos[1]?.carga)) as object;
    expect(carga).toMatchObject({ penalidad: '0.00', penalidadPerdonada: '72000.00' });
  });

  it('por el hotel y a tiempo no hay nada perdonado', async () => {
    await cancelar({ motivo: 'hotel' });
    expect(sede.eventos[1]?.carga).toMatchObject({ penalidadPerdonada: null });
  });

  it('solo vigentes: una que ya terminó responde como si no existiera', async () => {
    const pedido = { reservaId: ID, motivo: 'no-show', penalidadVista: '72000.00' } as const;
    const con = async (soloVigentes: boolean) => {
      const c = await sede.cancelar.consultar(quien, ID, soloVigentes);
      const r = await sede.cancelar.ejecutar(quien, pedido, soloVigentes);
      return [c, r].map((x) => (x.ok ? 'ok' : x.error.codigo));
    };
    sede.estado.ahora = '2027-01-13T15:00:00Z';
    expect(await con(true)).toEqual(['reserva.no_encontrada', 'reserva.no_encontrada']);
    expect(await con(false)).toEqual(['ok', 'ok']);
  });

  it('una que no existe', async () => {
    expect(await costo(uuid(9))).toBe('reserva.no_encontrada');
    expect(await cancelar({ reservaId: uuid(9) })).toBe('reserva.no_encontrada');
  });
});

describe('buscar por número', () => {
  const buscar = async (soloEnPie: boolean, numero = 1001) => {
    const r = await sede.ultimas.porNumero(quien, numero, soloEnPie);
    return r.ok ? r.valor.huesped : r.error.codigo;
  };

  it('con PIN, solo las que siguen en pie y no han terminado', async () => {
    expect([await buscar(true), await buscar(false)]).toEqual(['Ana Pérez', 'Ana Pérez']);
    expect(await buscar(false, 1002)).toBe('reserva.no_encontrada');
    sede.estado.ahora = '2027-01-13T15:00:00Z';
    expect([await buscar(true), await buscar(false)]).toEqual([
      'reserva.no_encontrada',
      'Ana Pérez',
    ]);
    sede.estado.ahora = '2026-12-22T15:00:00Z';
    await cancelar();
    expect(await buscar(true)).toBe('reserva.no_encontrada');
  });

  it('cancelada, ya no muestra a quien retiró su permiso', async () => {
    sede.reservas[0] = { ...sede.reservas[0]!, huespedId: RETIRADO };
    expect(await buscar(false)).toBe('Luis');
    await cancelar();
    expect(await buscar(false)).toBeNull();
  });
});
