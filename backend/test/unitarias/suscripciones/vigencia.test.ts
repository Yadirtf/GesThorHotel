import { describe, expect, it } from 'vitest';
import {
  cubren,
  estadoEn,
  sigueVivo,
  tramosDe,
  unir,
} from '../../../src/modulos/suscripciones/dominio/vigencia';
import type { Movimiento } from '../../../src/modulos/suscripciones/dominio/movimiento';
import { dia, otorgar, revocar } from './derechos-en-memoria';

const estado = (movimientos: readonly Movimiento[], fecha: string | Date) =>
  estadoEn(
    unir(tramosDe(movimientos, 'lavanderia')),
    typeof fecha === 'string' ? dia(fecha) : fecha,
  );

describe('estado de un módulo según su bitácora', () => {
  it('sin movimientos, o solo con los de otro módulo: sin contratar', () => {
    expect(estado([], '2026-01-10')).toBe('sin-contratar');
    expect(estado([otorgar('servicios', '2026-01-01', null)], '2026-01-10')).toBe('sin-contratar');
  });

  it('el vencimiento es exclusivo: en ese instante ya es solo lectura', () => {
    const m = [otorgar('lavanderia', '2026-01-01', '2026-02-01')];
    expect(estado(m, '2026-01-01')).toBe('activo');
    expect(estado(m, new Date(dia('2026-02-01').getTime() - 1))).toBe('activo');
    expect(estado(m, '2026-02-01')).toBe('solo-lectura');
  });

  it('un derecho futuro todavía no cuenta', () => {
    expect(estado([otorgar('lavanderia', '2026-03-01', null)], '2026-02-01')).toBe('sin-contratar');
  });

  it('pagar enero y marzo no regala febrero', () => {
    const m = [
      otorgar('lavanderia', '2026-01-01', '2026-02-01'),
      otorgar('lavanderia', '2026-03-01', '2026-04-01'),
    ];
    expect(estado(m, '2026-02-15')).toBe('solo-lectura');
    expect(estado(m, '2026-03-15')).toBe('activo');
  });

  it('un regalo más corto no acorta lo pagado, y apagar el regalo tampoco', () => {
    const m = [
      otorgar('lavanderia', '2026-01-01', '2026-06-01'),
      otorgar('lavanderia', '2026-01-05', '2026-01-10', 'regalo'),
      revocar('lavanderia', '2026-01-07', 'regalo'),
    ];
    expect(estado(m, '2026-05-01')).toBe('activo');
  });

  it('revocar corta desde ese instante y volver a otorgar lo abre', () => {
    const m = [otorgar('lavanderia', '2026-01-01', null), revocar('lavanderia', '2026-02-01')];
    expect(estado(m, '2026-01-31')).toBe('activo');
    expect(estado(m, '2026-02-01')).toBe('solo-lectura');
    expect(estado([...m, otorgar('lavanderia', '2026-03-01', null)], '2026-03-02')).toBe('activo');
  });

  it('revocar algo que aún no empieza lo deja como si nunca se hubiera tenido', () => {
    const m = [otorgar('lavanderia', '2026-05-01', null), revocar('lavanderia', '2026-02-01')];
    expect(estado(m, '2026-06-01')).toBe('sin-contratar');
    expect(sigueVivo(unir(tramosDe(m, 'lavanderia')), dia('2026-02-02'))).toBe(false);
  });
});

describe('cubrir un tiempo sin huecos', () => {
  const t = (desde: number, hasta: number) => ({ desde, hasta });
  it.each([
    ['tramos seguidos', [t(5, 10), t(0, 5)], t(1, 9), true],
    ['un hueco en medio', [t(0, 4), t(5, 10)], t(1, 9), false],
    ['empieza tarde', [t(2, 10)], t(1, 9), false],
    ['termina antes', [t(0, 8)], t(1, 9), false],
    ['sin vencimiento', [t(0, Infinity)], t(1, Infinity), true],
    ['ninguno', [], t(1, 9), false],
    ['un pedido que ya pasó', [], t(9, 9), true],
  ])('%s', (_caso, tramos, pedido, esperado) => {
    expect(cubren(tramos, pedido)).toBe(esperado);
  });
});
