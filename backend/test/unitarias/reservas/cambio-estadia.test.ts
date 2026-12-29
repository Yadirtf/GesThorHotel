import type { Fecha } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import {
  empiezaAUsarla,
  impideCambiar,
  minimaDelCambio,
  nochesQueCambian,
  tramosDe,
} from '../../../src/modulos/reservas/dominio/cambio-estadia';

/** Qué se puede cambiar de una reserva y qué noches cambian (#85). Los días son de enero de 2027. */
const f = (dia: number) => `2027-01-${String(dia).padStart(2, '0')}` as Fecha;
const lugar = (entrada: number, salida: number, habitacionId = 'a') => ({
  ...{ habitacionId, entrada: f(entrada), salida: f(salida) },
});
const ANTES = lugar(10, 13);

describe('noches que cambian', () => {
  it.each([
    ['las mismas', lugar(10, 13, 'b'), [], []],
    ['una más al final', lugar(10, 14), [f(13)], []],
    ['una más en cada punta', lugar(9, 14), [f(9), f(13)], []],
    ['una menos', lugar(10, 12), [], [f(12)]],
    ['corridas un día', lugar(11, 14), [f(13)], [f(10)]],
    ['a otras fechas', lugar(20, 21), [f(20)], [f(10), f(11), f(12)]],
  ])('%s', (_, despues, agregadas, quitadas) => {
    expect(nochesQueCambian(ANTES, despues)).toEqual({ agregadas, quitadas });
  });
});

describe('cuándo se puede', () => {
  const impide = (
    despues: ReturnType<typeof lugar>,
    hoy: number,
    { cuesta = false, cancelada = false, llego = false, salio = false } = {},
  ) =>
    impideCambiar(
      {
        cancelacion: cancelada ? ({} as never) : null,
        llegada: llego ? ({} as never) : null,
        cierre: salio ? ({} as never) : null,
      },
      ANTES,
      despues,
      {
        hoy: f(hoy),
        cancelarCuesta: cuesta,
      },
    );

  it('antes de llegar se cambia todo, si cancelar todavía es gratis', () => {
    expect(impide(lugar(20, 21, 'b'), 10)).toBeNull();
    expect(impide(lugar(10, 12), 9, { cuesta: true })).toBe('reserva.quitar_noches_cuesta');
    // Correrla un día también quita una noche.
    expect(impide(lugar(11, 14), 9, { cuesta: true })).toBe('reserva.quitar_noches_cuesta');
    expect(impide(lugar(9, 14, 'b'), 9, { cuesta: true })).toBeNull();
  });

  it('desde el día siguiente a la entrada solo se alarga, hasta el día de salida', () => {
    expect(impide(lugar(10, 14), 11, { cuesta: true })).toBeNull();
    expect(impide(lugar(10, 14), 13, { cuesta: true })).toBeNull();
    for (const otro of [lugar(10, 14, 'b'), lugar(11, 14), lugar(10, 12), lugar(9, 13)])
      expect(impide(otro, 11)).toBe('reserva.no_se_puede_mover');
    expect(impide(lugar(10, 14), 14)).toBe('reserva.ya_termino');
  });

  it('desde el check-in solo se alarga, también el mismo día', () => {
    expect(impide(lugar(10, 14), 10, { llego: true })).toBeNull();
    for (const otro of [lugar(10, 14, 'b'), lugar(11, 14), lugar(10, 12)])
      expect(impide(otro, 10, { llego: true })).toBe('reserva.ya_llego');
  });

  it('con el check-out hecho no cambia nada, tampoco se alarga', () => {
    expect(impide(lugar(10, 14), 13, { llego: true, salio: true })).toBe('reserva.ya_salio');
  });

  it('una cancelada no se cambia', () => {
    expect(impide(lugar(10, 14), 9, { cancelada: true })).toBe('reserva.ya_cancelada');
  });
});

describe('estancia mínima', () => {
  const de = (minimo: number, hoy = 5) => {
    const minimos = [{ desde: f(1), hasta: f(31), minimo }];
    return (d: ReturnType<typeof lugar>) => minimaDelCambio(ANTES, d, f(hoy), minimos);
  };

  it('se vuelve a mirar si cambia la entrada o se queda menos', () => {
    expect([lugar(9, 11), lugar(10, 12)].map(de(3))).toEqual([3, 3]);
    expect([lugar(10, 14), lugar(10, 13, 'b'), lugar(9, 13)].map(de(3))).toEqual([
      null,
      null,
      null,
    ]);
  });

  it('quitar noches el día en que llega no la esquiva', () => {
    expect(de(3, 10)(lugar(10, 11))).toBe(3);
  });

  it('una que se vendió con menos se puede acortar', () => {
    expect(de(5, 10)(lugar(10, 12))).toBeNull();
  });
});

it('las noches seguidas van en un tramo y las de cada punta aparte', () => {
  expect(tramosDe([f(8), f(9), f(13)])).toEqual([
    { entrada: f(8), salida: f(10) },
    { entrada: f(13), salida: f(14) },
  ]);
});

it('empieza a usar la habitación hoy solo si antes no la tenía esa noche', () => {
  const hoy = (despues: ReturnType<typeof lugar>, dia: number) =>
    empiezaAUsarla(ANTES, despues, f(dia));
  expect(hoy(lugar(10, 13, 'b'), 10)).toBe(true);
  expect(hoy(lugar(10, 13, 'b'), 9)).toBe(false);
  expect(hoy(lugar(10, 14), 12)).toBe(false);
  expect(hoy(lugar(10, 14), 13)).toBe(true);
});
