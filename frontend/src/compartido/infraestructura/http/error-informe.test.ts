import { expect, it } from 'vitest';

import { aErrorInforme } from './error-informe';

it('distingue la fila del servidor de la señal del hotel', () => {
  const de = (estado: number) => aErrorInforme({ tipo: 'respuesta', estado, cuerpo: {} });
  expect(aErrorInforme({ tipo: 'tiempo-agotado', tiempoLimiteMs: 1 })).toBe('ocupado');
  expect(aErrorInforme({ tipo: 'red' })).toBe('sin-conexion');
  expect([503, 429, 403, 400, 500].map(de)).toEqual([
    ...['ocupado', 'muy-seguido', 'sin-permiso', 'fechas', 'inesperado'],
  ]);
  expect(aErrorInforme({ tipo: 'formato' })).toBe('inesperado');
});
