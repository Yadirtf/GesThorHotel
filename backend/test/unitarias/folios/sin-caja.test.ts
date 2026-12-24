import type { Resultado } from '@gesthor/dominio';
import { expect, it } from 'vitest';
import type { VistaFolio } from '../../../src/modulos/folios/aplicacion/vista-folio';
import type { ErrorFolio } from '../../../src/modulos/folios/dominio/errores-folio';
import { quien, uuid } from '../reservas/reservas-en-memoria';
import { cuentaDe, foliosEnMemoria, HOY, pesos, RESERVA } from './folios-en-memoria';

/** Sin la caja abierta no entra ni sale dinero (#97, ADR-0030). */
const como = (r: Resultado<VistaFolio, ErrorFolio>) =>
  r.ok ? r.valor.totales.saldo.aTexto() : r.error.codigo;
/** Pagó los $ 540.000 y cerró su caja. */
async function cerrada() {
  const f = foliosEnMemoria();
  const pagar = (n: number, monto = 540_000n, saldoVisto = 540_000n) =>
    f.pagar.ejecutar(quien, {
      ...{ movimientoId: uuid(n), reservaId: RESERVA, medio: 'tarjeta' as const, cuenta: 1 },
      ...{ monto: pesos(monto), saldoVisto: pesos(saldoVisto) },
    });
  expect(como(await pagar(1))).toBe('0.00');
  f.estado.conCaja = false;
  const agua = { reservaId: RESERVA, concepto: 'Agua', monto: pesos(5_000n) };
  const cargar = () => f.cargar.ejecutar(quien, { ...agua, movimientoId: uuid(2) }, false);
  return { ...f, pagar, cargar };
}

it('el consumo entra y el pago no, sin dejar rastro', async () => {
  const f = await cerrada();
  expect(como(await f.cargar())).toBe('5000.00');
  expect(como(await f.pagar(3, 5_000n, 5_000n))).toBe('folio.caja_cerrada');
  expect([f.movimientos.length, f.eventos.length]).toEqual([2, 2]);
});

it('la devolución tampoco', async () => {
  const f = await cerrada();
  f.estado.cuenta = cuentaDe(HOY, { cancelacion: { penalidad: pesos(108_000n) } });
  const pedido = {
    ...{ movimientoId: uuid(3), reservaId: RESERVA, medio: 'efectivo' as const, cuenta: 1 },
    ...{ monto: pesos(432_000n), aFavorVisto: pesos(432_000n) },
  };
  expect(como(await f.devolver.ejecutar(quien, pedido, true))).toBe('folio.caja_cerrada');
  expect(f.movimientos).toHaveLength(1);
});

it('repetir el que ya entró responde la cuenta; su id con otros datos, no', async () => {
  const f = await cerrada();
  expect(como(await f.pagar(1))).toBe('0.00');
  expect(como(await f.pagar(1, 1_000n))).toBe('folio.id_en_uso');
});

it('si el cobro igual no se podía, no manda a abrir la caja', async () => {
  const f = await cerrada();
  await f.cargar();
  expect(como(await f.pagar(3, 5_000n, 9_000n))).toBe('folio.saldo_cambio');
});
