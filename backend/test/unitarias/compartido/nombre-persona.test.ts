import { describe, expect, it } from 'vitest';
import { leerNombrePersona } from '../../../src/compartido/dominio/nombre-persona';

describe('leerNombrePersona', () => {
  it('colapsa espacios y acepta tildes, ñ y emojis simples', () => {
    expect(leerNombrePersona('  Ana   María  Ñúñez ')).toBe('Ana María Ñúñez');
    expect(leerNombrePersona('Lu 🙂')).toBe('Lu 🙂');
  });

  it('rechaza NUL, control, invisibles, bidi y sustitutos sueltos', () => {
    for (const nombre of ['Ana\u0000Nul', 'Ana\u0007', '​​​', '‮anilorac', 'Ana\uD800']) {
      expect(leerNombrePersona(nombre), JSON.stringify(nombre)).toBeNull();
    }
  });

  it('rechaza rellenos que se ven en blanco y marcas apiladas', () => {
    for (const nombre of [
      '\u3164\u3164',
      'Ana \u1160',
      '\u2800\u2800',
      'Ana\u0301\u0301\u0301\u0301',
    ]) {
      expect(leerNombrePersona(nombre), JSON.stringify(nombre)).toBeNull();
    }
    expect(leerNombrePersona('José Ñoño')).toBe('José Ñoño');
  });

  it('exige de 2 a 120 caracteres y al menos una letra', () => {
    expect(leerNombrePersona('A')).toBeNull();
    expect(leerNombrePersona('12345')).toBeNull();
    expect(leerNombrePersona('x'.repeat(121))).toBeNull();
    expect(leerNombrePersona('x'.repeat(120))).toHaveLength(120);
  });
});
