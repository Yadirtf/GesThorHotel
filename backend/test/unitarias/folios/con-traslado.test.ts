import { describe, expect, it } from 'vitest';
import { quien, uuid } from '../reservas/reservas-en-memoria';
import { ANDINOS, armar, como } from './apoyo-trasladar';
import { pesos, RESERVA } from './folios-en-memoria';

/** Lo que se puede hacer con una cuenta mientras una empresa la debe (#101, ADR-0033, punto 5). */
describe('mientras una empresa la debe', () => {
  const autoriza = { autoriza: true, tambienPropios: true };
  const anulador =
    (m: ReturnType<typeof armar>, puede = autoriza) =>
    async (n: number, tipo: 'consumo' | 'pago' = 'consumo') =>
      como(
        await m.anular.ejecutar(
          quien,
          RESERVA,
          { movimientoId: uuid(n), tipo, motivo: 'repetido' },
          puede,
        ),
      );

  it.each([4_999n, 5_000n, 90_000n])(
    'un consumo ya pasado no se anula, aunque otro de %d lo tape; el posterior sí',
    async (otro) => {
      const m = armar();
      await m.consumo(50);
      await m.pasar(1, 545_000n);
      await m.consumo(51, otro);
      const anular = anulador(m, { ...autoriza, autoriza: false });
      expect(await anular(50)).toBe('folio.deshacer_traslado');
      expect(await anular(51)).toBe('0.00');
      await m.deshacer();
      expect(await anular(50)).toBe('540000.00');
    },
  );

  it('una devolución que aumentó lo que se pasó no se anula; un pago sí, y vuelve a faltar', async () => {
    const m = armar({ companiaId: ANDINOS, cancelacion: { penalidad: pesos(100_000n) } });
    const dinero = (n: number, monto: bigint) => ({
      ...{ id: uuid(n), reservaId: RESERVA, tipo: 'pago' as const, concepto: null, cuenta: 1 },
      ...{ medio: 'efectivo' as const, monto: pesos(monto), anulacion: null },
      registradoEn: new Date(m.estado.ahora),
    });
    m.movimientos.push(dinero(60, 60_000n), dinero(61, -20_000n));
    expect(await m.pasar(1, 60_000n)).toBe('0.00');
    const anular = anulador(m);
    expect(await anular(61, 'pago')).toBe('folio.deshacer_traslado');
    expect(await anular(60, 'pago')).toBe('60000.00');
  });

  it('si la empresa ya pagó, solo se deshace lo que todavía debe en la sede', async () => {
    const m = armar();
    await m.pasar(1);
    m.estado.pagado = pesos(1n);
    expect(await m.deshacer()).toBe('folio.traslado_pagado');
    expect(m.traslados).toHaveLength(1);
    m.estado.pagado = pesos(0n);
    // Con lo que retuvo quedaría por encima del 15 % de lo que se le ha pasado.
    m.estado.retenido = pesos(1n);
    expect(await m.deshacer()).toBe('folio.traslado_pagado');
    m.estado.retenido = pesos(0n);
    expect(await m.deshacer()).toBe('540000.00');
  });

  it('lo que el huésped pagó después y sobra es suyo: se le devuelve sin deshacer nada', async () => {
    const m = armar();
    await m.pasar(1);
    await m.consumo(50, 8_000n);
    const pago = { movimientoId: uuid(60), reservaId: RESERVA, cuenta: 1 };
    const medio = 'efectivo' as const;
    await m.pagar.ejecutar(quien, {
      ...{ ...pago, medio, monto: pesos(8_000n), saldoVisto: pesos(8_000n) },
    });
    expect(await anulador(m)(50)).toBe('-8000.00');
    const devolver = async (monto: bigint) =>
      como(
        await m.devolver.ejecutar(
          quien,
          {
            ...{ ...pago, movimientoId: uuid(61), medio },
            ...{ monto: pesos(monto), aFavorVisto: pesos(8_000n) },
          },
          true,
        ),
      );
    expect(await devolver(8_001n)).toBe('folio.devolucion_mayor_a_favor');
    expect(await devolver(8_000n)).toBe('0.00');
  });

  it('no se le quita a la empresa lo que ya debe al dividir la cuenta; lo nuevo sí se mueve', async () => {
    const m = armar();
    await m.pasar(1);
    await m.consumo(50);
    const mover = async (consumoId: string | null) =>
      como(
        await m.repartir.ejecutar(quien, RESERVA, {
          versionVista: 0,
          cargos: [{ consumoId, porcentajes: [0, 100, 0, 0, 0] }],
        }),
      );
    expect(await mover(null)).toBe('folio.deshacer_traslado');
    expect(await mover(uuid(50))).toBe('5000.00');
    // Cada cuenta se pasa por separado, y a la que ya paga una recepción no la elige.
    expect(await m.pasar(2, 5_000n, { cuenta: 2 })).toBe('0.00');
  });
});
