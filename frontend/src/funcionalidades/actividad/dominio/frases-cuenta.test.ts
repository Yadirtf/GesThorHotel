import { describe, expect, it } from 'vitest';

import type { Cambio } from './actividad';
import { detallesDe } from './detalles';
import { movimientoDe } from './ejemplos';
import { contar } from './frases';
import { hoyEnColombia } from './por-dia';

const HOY = hoyEnColombia(new Date('2026-12-22T15:00:00Z'));
type Parcial = Parameters<typeof movimientoDe>[0];
const frase = (m: Parcial) => {
  const { quien, que } = contar(movimientoDe(m));
  return [quien, que].filter(Boolean).join(' ');
};
const detalle = (cambios: readonly Cambio[], campos: readonly string[] = []) =>
  detallesDe(movimientoDe({ detalle: { cambios, campos } }), HOY).map((l) =>
    l.replace(/\u00a0/g, ' '),
  );

describe('la cuenta de una reserva (#86)', () => {
  it('dice qué se anotó, cuánto y con qué se pagó', () => {
    const referencia = '1042';
    expect(frase({ tipo: 'folios.consumo-cargado', detalle: { referencia } })).toBe(
      'Luis Pérez agregó un consumo en la cuenta de la reserva 1042',
    );
    expect(frase({ tipo: 'folios.pago-registrado', detalle: { referencia } })).toBe(
      'Luis Pérez registró un pago en la cuenta de la reserva 1042',
    );
    const [monto, medio] = detalle([
      { campo: 'pago', de: null, antes: null, despues: '180000.00' },
      { campo: 'medio', de: null, antes: null, despues: 'nequi' },
    ]);
    expect(monto).toMatch(/^Valor: \$\s180\.000$/);
    expect(medio).toBe('Forma de pago: Nequi');
  });

  it('dice qué se anuló, cuánto valía y por qué (#87)', () => {
    expect(frase({ tipo: 'folios.pago-anulado', detalle: { referencia: '1042' } })).toBe(
      'Luis Pérez anuló un pago en la cuenta de la reserva 1042',
    );
    const [monto, porQue] = detalle([
      { campo: 'pago', de: null, antes: '180000.00', despues: null },
      { campo: 'motivoAnulacion', de: null, antes: null, despues: 'medio-equivocado' },
    ]);
    expect(monto).toMatch(/^Valor: \$\s180\.000$/);
    expect(porQue).toBe('Por qué: la forma de pago estaba mal');
  });
});
