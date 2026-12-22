import { describe, expect, it } from 'vitest';
import { esPinObvio } from '../src/index.js';

describe('esPinObvio', () => {
  it.each([
    '000000',
    '010101',
    '000001',
    '112211',
    '123456',
    '890123',
    '901234',
    '654321',
    '321098',
  ])('%s se adivina primero', (pin) => {
    expect(esPinObvio(pin)).toBe(true);
  });
  it.each(['123123', '112233', '775500'])('%s es un patrón', (pin) => {
    expect(esPinObvio(pin)).toBe(true);
  });
  it.each(['482915', '590318', '112235', '123124', '135790'])('%s sirve', (pin) => {
    expect(esPinObvio(pin)).toBe(false);
  });
});
