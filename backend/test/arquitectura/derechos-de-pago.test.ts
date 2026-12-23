import { globSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

/**
 * dependency-cruiser ve de qué archivo se importa, no qué nombre: `DerechosDePago` sale por el índice de suscripciones
 * junto a lo que cualquiera puede usar. Enciende lo pagado, así que solo lo nombra cobros (#82, ADR-0011).
 */
it('solo cobros enciende y apaga lo pagado', () => {
  const otros = globSync('src/**/*.ts')
    .filter((f) => !/^src\/modulos\/(cobros|suscripciones)\//.test(f.replaceAll('\\', '/')))
    .filter((f) => readFileSync(f, 'utf8').includes('DerechosDePago'));
  expect(otros).toEqual([]);
});
