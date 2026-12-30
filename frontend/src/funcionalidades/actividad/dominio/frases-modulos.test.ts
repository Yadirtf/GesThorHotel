import { describe, expect, it } from 'vitest';

import { detallesDe } from './detalles';
import { movimientoDe } from './ejemplos';
import { contar } from './frases';
import { hoyEnColombia } from './por-dia';

type Parcial = Parameters<typeof movimientoDe>[0];

describe('módulos en la actividad (#64, #74)', () => {
  it.each<[string, Parcial]>([
    [
      'Se encendió el módulo Restaurante',
      {
        tipo: 'suscripciones.modulo-encendido',
        autor: null,
        detalle: { referencia: 'Restaurante' },
      },
    ],
    [
      'GesThorHotel dio de prueba el módulo Restaurante',
      {
        tipo: 'suscripciones.modulo-encendido',
        autor: null,
        detalle: { referencia: 'Restaurante', variante: 'prueba' },
      },
    ],
    [
      'Luis Pérez regaló el módulo Restaurante',
      {
        tipo: 'suscripciones.modulo-encendido',
        detalle: { referencia: 'Restaurante', variante: 'regalo' },
      },
    ],
    [
      'GesThorHotel retiró la prueba del módulo Restaurante',
      {
        tipo: 'suscripciones.modulo-apagado',
        autor: null,
        detalle: { referencia: 'Restaurante', variante: 'prueba' },
      },
    ],
    [
      'Se apagó el módulo Restaurante',
      {
        tipo: 'suscripciones.modulo-apagado',
        autor: null,
        detalle: { referencia: 'Restaurante' },
      },
    ],
  ])('%s', (esperada, movimiento) => {
    const { quien, que } = contar(movimientoDe(movimiento));
    expect([quien, que].filter(Boolean).join(' ')).toBe(esperada);
  });

  it('una prueba dice su último día', () => {
    const cambios = [{ campo: 'ultimoDia', de: null, antes: null, despues: '2026-12-28' }] as const;
    const dado = movimientoDe({ tipo: 'suscripciones.modulo-encendido', detalle: { cambios } });
    expect(detallesDe(dado, hoyEnColombia(new Date('2026-12-22T15:00:00Z')))).toEqual([
      'Último día: 28 de diciembre',
    ]);
  });
});
