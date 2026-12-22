import { describe, expect, it } from 'vitest';

import { puedeEn, sedeInicial, type SedeAcceso } from './acceso';

const sede = (sedeId: string, permisos: SedeAcceso['permisos'] = []): SedeAcceso => ({
  sedeId,
  nombre: sedeId,
  rol: 'recepcion',
  permisos,
  modulos: [],
});

describe('sede en la que se trabaja', () => {
  it('con una sola sede, esa, sin importar lo guardado', () => {
    expect(sedeInicial([sede('a')], null)).toBe('a');
    expect(sedeInicial([sede('a')], 'otra')).toBe('a');
  });

  it('con varias, la guardada si sigue en su lista; si no, ninguna', () => {
    expect(sedeInicial([sede('a'), sede('b')], 'b')).toBe('b');
    expect(sedeInicial([sede('a'), sede('b')], 'c')).toBeNull();
    expect(sedeInicial([sede('a'), sede('b')], null)).toBeNull();
    expect(sedeInicial([], 'a')).toBeNull();
  });

  it('los permisos son los de la sede activa', () => {
    expect(puedeEn(sede('a', ['equipo.ver']), 'equipo.ver')).toBe(true);
    expect(puedeEn(sede('a'), 'equipo.ver')).toBe(false);
    expect(puedeEn(null, 'equipo.ver')).toBe(false);
  });
});
