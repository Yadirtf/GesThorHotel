import { expect, it } from 'vitest';

import { textoRango } from './textos-rango';

it.each([
  ['2026-12-01', '2026-12-31', 'Del 1 al 31 de diciembre'],
  ['2026-12-20', '2026-12-20', '20 de diciembre'],
  ['2026-11-28', '2026-12-04', 'Del 28 de noviembre al 4 de diciembre'],
  ['2025-12-01', '2025-12-31', 'Del 1 al 31 de diciembre de 2025'],
  ['2026-12-30', '2027-01-28', 'Del 30 de diciembre de 2026 al 28 de enero de 2027'],
])('%s a %s', (desde, hasta, texto) => {
  expect(textoRango(desde, hasta, '2026-12-30')).toBe(texto);
});
