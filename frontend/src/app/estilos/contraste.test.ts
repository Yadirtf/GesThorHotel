import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { contraste, leerTokens } from './contraste';

const tema = readFileSync(resolve(import.meta.dirname, 'tema.css'), 'utf8');

const claro = leerTokens(tema, ':root');
// Sin mezclar con el claro: cada token debe estar definido en el bloque oscuro.
const oscuro = leerTokens(tema, ":root[data-tema='oscuro']");

/** Pares de texto y fondo que usa la interfaz: WCAG AA pide 4,5:1. */
const TEXTO: readonly (readonly [string, string])[] = [
  ['texto', 'fondo'],
  ['texto', 'superficie'],
  ['texto', 'superficie-alterna'],
  ['texto-suave', 'fondo'],
  ['texto-suave', 'superficie'],
  ['texto-suave', 'superficie-alterna'],
  ['primario', 'fondo'],
  ['primario', 'superficie'],
  ['sobre-primario', 'primario'],
  ['sobre-primario', 'primario-hover'],
  ['enlace', 'fondo'],
  ['enlace', 'superficie'],
  ['exito-texto', 'exito-fondo'],
  ['info-texto', 'info-fondo'],
  ['advertencia-texto', 'advertencia-fondo'],
  ['peligro-texto', 'peligro-fondo'],
  ['peligro-texto', 'superficie'],
  ['peligro-texto', 'fondo'],
  ['sobre-peligro', 'peligro'],
  ['texto', 'exito-fondo'],
  ['texto', 'peligro-fondo'],
  ['texto', 'advertencia-fondo'],
  ['texto', 'info-fondo'],
  ['sobre-marca', 'marca'],
  ['sobre-marca-suave', 'marca'],
  ['acento', 'marca'],
  ['acento-texto', 'fondo'],
  ['acento-texto', 'superficie'],
  ['exito-texto', 'superficie'],
  ['marca', 'acento'],
  ['acento-texto', 'superficie-alterna'],
];

/** Bordes de controles e indicador de foco: WCAG 1.4.11 pide 3:1. */
const NO_TEXTO: readonly (readonly [string, string])[] = [
  ['borde-control', 'superficie'],
  ['borde-control', 'fondo'],
  ['enfoque', 'fondo'],
  ['enfoque', 'superficie'],
  ['peligro', 'superficie'],
  ['exito', 'superficie'],
  ['primario', 'superficie-alterna'],
];

describe.each([
  ['claro', claro],
  ['oscuro', oscuro],
])('contraste del tema %s', (_nombre, tokens) => {
  const valor = (token: string) => {
    const color = tokens[token];
    if (!color) throw new Error(`Falta el token --${token}`);
    return color;
  };

  it.each(TEXTO)('%s sobre %s cumple 4,5:1', (frente, fondo) => {
    expect(contraste(valor(frente), valor(fondo))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(NO_TEXTO)('%s sobre %s cumple 3:1', (frente, fondo) => {
    expect(contraste(valor(frente), valor(fondo))).toBeGreaterThanOrEqual(3);
  });
});

describe('contraste', () => {
  it('calcula la razón WCAG', () => {
    expect(contraste('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contraste('#777777', '#777777')).toBe(1);
  });

  it('falla si un token no es un color hexadecimal (oklch, var()...)', () => {
    expect(() => leerTokens(':root {\n  --texto: var(--otro);\n}', ':root')).toThrow(/--texto/);
  });

  it('rechaza colores que no son hexadecimales de 6 dígitos', () => {
    expect(() => contraste('red', '#ffffff')).toThrow(/hexadecimal/);
  });
});
