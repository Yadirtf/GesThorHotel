import { describe, expect, it } from 'vitest';
import { leerTextoVisible } from '../src/index.js';

const LARGO = { minimo: 2, maximo: 10 };

describe('leerTextoVisible', () => {
  it('colapsa espacios y cuenta caracteres, no unidades', () => {
    expect(leerTextoVisible('  Con   café ', LARGO)).toBe('Con café');
    expect(leerTextoVisible(`a${'🙂'.repeat(9)}`, LARGO)).toHaveLength(19);
  });

  it.each([
    'a',
    'x'.repeat(11),
    '--',
    'a\u0000b',
    'a\u202Eb',
    'a\u3164',
    'a\u0301\u0301\u0301\u0301',
  ])('rechaza %j', (texto) => {
    expect(leerTextoVisible(texto, LARGO)).toBeNull();
  });
});
