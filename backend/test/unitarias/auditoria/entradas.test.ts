import { describe, expect, it } from 'vitest';
import { dispositivoDe } from '../../../src/compartido/dominio/dispositivo';
import { leerPeriodo } from '../../../src/modulos/auditoria/dominio/periodo';
import { escribirCursor, leerCursor } from '../../../src/modulos/auditoria/presentacion/cursor';

const codigo = (desde: string, hasta: string) => {
  const r = leerPeriodo({ desde, hasta });
  return r.ok ? 'ok' : r.error.codigo;
};

describe('periodo', () => {
  it('admite 92 días y no 93', () => {
    expect(codigo('2026-10-01', '2026-12-31')).toBe('ok');
    expect(codigo('2026-10-01', '2027-01-01')).toBe('auditoria.periodo_largo');
  });

  it.each([
    ['2026-12-02', '2026-12-01'],
    ['2026-02-30', '2026-03-01'],
    ['1999-01-01', '1999-01-02'],
    ['9999-12-31', '9999-12-31'],
    ['ayer', 'hoy'],
  ])('rechaza %s a %s', (desde, hasta) => {
    expect(codigo(desde, hasta)).toBe('auditoria.fechas_invalidas');
  });
});

describe('cursor', () => {
  const posicion = {
    ocurridoEn: new Date('2026-12-22T10:00:00.123Z'),
    id: 'aaaaaaaa-0000-4000-8000-000000000001',
  };
  const crudo = (valor: unknown) => Buffer.from(JSON.stringify(valor)).toString('base64url');

  it('va y vuelve igual', () => {
    expect(leerCursor(escribirCursor(posicion))).toEqual(posicion);
  });

  it.each([
    '',
    '%%%',
    'null',
    crudo(null),
    crudo({ e: '2026-12-22', i: posicion.id }),
    crudo({ e: '0000-01-01T00:00:00.000Z', i: posicion.id }),
    crudo({ e: '9999-01-01T00:00:00.000Z', i: posicion.id }),
    crudo({ e: '2026-12-22T10:00:00.123Z', i: "' OR 1=1" }),
    crudo({ e: '2026-12-22T10:00:00.123Z', i: posicion.id, x: 1 }),
  ])('uno ajeno o alterado (%s) no vale', (cursor) => {
    expect(leerCursor(cursor)).toBeNull();
  });
});

describe('dispositivo', () => {
  it.each([
    ['Mozilla/5.0 (Linux; Android 14) Chrome/140.0 Mobile Safari/537.36', 'celular'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 'celular'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0', 'computador'],
    ['curl/8.0', null],
    ['', null],
    [undefined, null],
  ])('%s: %s', (agente, esperado) => {
    expect(dispositivoDe(agente)).toBe(esperado);
  });
});
