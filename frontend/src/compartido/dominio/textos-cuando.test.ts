import { describe, expect, it } from 'vitest';

import { textoCuando } from './textos-tiempo';

describe('textoCuando', () => {
  it('dice el año solo si no es el de hoy en el hotel', () => {
    const instante = new Date('2026-12-23T16:02:00Z');
    expect(textoCuando(instante, new Date('2026-12-24T12:00:00Z'))).not.toContain('2026');
    // En Bogotá todavía es 2026.
    expect(textoCuando(instante, new Date('2027-01-01T03:00:00Z'))).not.toContain('2026');
    expect(textoCuando(instante, new Date('2027-01-01T12:00:00Z'))).toContain('2026');
  });
});
