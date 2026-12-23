import { leerFecha } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';

import { agarreEn, franjaDe, nochesAlMover } from './arrastre';

const f = (texto: string) => leerFecha(texto) ?? (undefined as never);
const HOY = f('2026-12-10');
const FUTURA = { entrada: f('2026-12-12'), salida: f('2026-12-15') };
const EN_CURSO = { entrada: f('2026-12-08'), salida: f('2026-12-11') };

describe('agarreEn', () => {
  const entera = { vieneDeAntes: false, sigueDespues: false };
  it('de los bordes cambia un día y del centro se mueve entera', () => {
    expect([5, 60, 115].map((x) => agarreEn(x, 120, entera))).toEqual([
      'llegada',
      'entera',
      'salida',
    ]);
  });
  it('en una muy corta el centro sigue sirviendo, y un borde cortado no es un borde', () => {
    expect(agarreEn(12, 24, entera)).toBe('entera');
    expect(agarreEn(2, 120, { ...entera, vieneDeAntes: true })).toBe('entera');
    expect(agarreEn(118, 120, { ...entera, sigueDespues: true })).toBe('entera');
  });
});

describe('nochesAlMover', () => {
  it('entera conserva las noches y no pasa de hoy hacia atrás', () => {
    expect(nochesAlMover(FUTURA, 'entera', 2, HOY)).toEqual({
      entrada: '2026-12-14',
      salida: '2026-12-17',
    });
    expect(nochesAlMover(FUTURA, 'entera', -9, HOY)).toEqual({
      entrada: '2026-12-10',
      salida: '2026-12-13',
    });
  });
  it('de un borde cambia solo ese día y siempre queda una noche', () => {
    expect(nochesAlMover(FUTURA, 'llegada', 9, HOY)).toEqual({ ...FUTURA, entrada: '2026-12-14' });
    expect(nochesAlMover(FUTURA, 'llegada', -9, HOY)).toEqual({ ...FUTURA, entrada: '2026-12-10' });
    expect(nochesAlMover(FUTURA, 'salida', -9, HOY)).toEqual({ ...FUTURA, salida: '2026-12-13' });
  });
  it('si ya empezó solo se alarga', () => {
    expect(nochesAlMover(EN_CURSO, 'entera', 3, HOY)).toEqual(EN_CURSO);
    expect(nochesAlMover(EN_CURSO, 'llegada', -1, HOY)).toEqual(EN_CURSO);
    expect(nochesAlMover(EN_CURSO, 'salida', -1, HOY)).toEqual(EN_CURSO);
    expect(nochesAlMover(EN_CURSO, 'salida', 2, HOY)).toEqual({
      ...EN_CURSO,
      salida: '2026-12-13',
    });
  });
});

describe('franjaDe', () => {
  it('va de mitad a mitad del día y se corta donde acaba lo que se ve', () => {
    const vista = { desde: f('2026-12-10'), hasta: f('2026-12-20') };
    expect(franjaDe(FUTURA, vista)).toEqual({ inicio: 0.25, fin: 0.55 });
    expect(franjaDe(EN_CURSO, vista)).toEqual({ inicio: 0, fin: 0.15 });
  });
});
