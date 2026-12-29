import { describe, expect, it } from 'vitest';

import type { Cambio, Tipo } from './actividad';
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
    expect(porQue).toBe('Por qué: se pagó o se devolvió de otra forma');
  });

  it('dice a qué empresa pasó la cuenta, cuánto y por qué se le quitó (#101)', () => {
    const que = (tipo: Tipo) => frase({ tipo, detalle: { referencia: '1042' } });
    expect(que('folios.saldo-trasladado')).toBe(
      'Luis Pérez pasó a una empresa la cuenta de la reserva 1042',
    );
    expect(que('folios.traslado-deshecho')).toBe(
      'Luis Pérez le quitó a una empresa la cuenta de la reserva 1042',
    );
    const [empresa, valor, porQue] = detalle([
      { campo: 'empresa', de: null, antes: 'Andinos', despues: null },
      { campo: 'trasladado', de: null, antes: '180000.00', despues: null },
      { campo: 'motivoTraslado', de: null, antes: null, despues: 'empresa-no-acepta' },
    ]);
    expect(empresa).toBe('Empresa: Andinos');
    expect(valor).toMatch(/^Valor: \$\s180\.000$/);
    expect(porQue).toBe('Por qué: la empresa no la aceptó');
  });

  it('dice quién hizo el check-out, y por qué se deshizo (#102)', () => {
    const que = (tipo: Tipo) => frase({ tipo, detalle: { referencia: '1042' } });
    expect(que('folios.estadia-cerrada')).toBe('Luis Pérez hizo el check-out de la reserva 1042');
    expect(que('folios.salida-deshecha')).toBe(
      'Luis Pérez deshizo el check-out de la reserva 1042',
    );
    expect(
      detalle([{ campo: 'motivoDeshacer', de: null, antes: null, despues: 'falta-un-consumo' }]),
    ).toEqual(['Por qué: faltaba un consumo']);
  });

  it('dice que se fue antes, y cuánto bajó el hospedaje (#102)', () => {
    expect(frase({ tipo: 'folios.salida-anticipada', detalle: { referencia: '1042' } })).toBe(
      'Luis Pérez anotó que el huésped se va antes en la reserva 1042',
    );
    const [, total] = detalle([
      { campo: 'salida', de: null, antes: '2026-12-24', despues: '2026-12-22' },
      { campo: 'total', de: null, antes: '540000.00', despues: '180000.00' },
    ]);
    expect(total).toMatch(/^Total: antes \$\s540\.000, ahora \$\s180\.000$/);
  });

  it('dice cómo quedó dividida, y de qué cuenta es un pago (#96)', () => {
    expect(frase({ tipo: 'folios.cuenta-repartida', detalle: { referencia: '1042' } })).toBe(
      'Luis Pérez cambió quién paga en la cuenta de la reserva 1042',
    );
    expect(
      detalle([
        { campo: 'cuentas', de: null, antes: '1', despues: '2' },
        { campo: 'pagaHospedaje', de: null, antes: '100', despues: '0-100' },
        { campo: 'consumosRepartidos', de: null, antes: null, despues: '3' },
        { campo: 'cuenta', de: null, antes: null, despues: '2' },
      ]),
    ).toEqual([
      'En cuántas cuentas: antes 1, ahora 2',
      'Hospedaje: antes Cuenta 1: 100 %, ahora Cuenta 2: 100 %',
      'Consumos que cambiaron de quién los paga: 3',
      'Cuenta: 2',
    ]);
  });
});
