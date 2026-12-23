import { describe, expect, it } from 'vitest';

import { queSeBusca } from './que-se-busca';

describe('Cómo se busca a un huésped (#84)', () => {
  it.each([
    ['Luz', 'nombre'],
    ['María de los Ángeles de la Cruz', 'nombre'],
    ['1.032.456.789', 'numero'],
    ['300 123 4567', 'numero'],
    ['AB123456', 'numero'],
  ])('«%s» por %s', (texto, como) => {
    expect(queSeBusca(texto)).toBe(como);
  });

  it.each([
    '',
    'Lu',
    'a b c',
    'a\u0301\u0301\u0301',
    'uno dos tres cuatro '.repeat(4),
    '1042',
    '104',
  ])('«%s» no se le pregunta a la API', (texto) => {
    expect(queSeBusca(texto)).toBeNull();
  });
});
