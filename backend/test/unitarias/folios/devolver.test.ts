import { type Resultado, sumarDias } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import type { VistaFolio } from '../../../src/modulos/folios/aplicacion/vista-folio';
import type { ErrorFolio } from '../../../src/modulos/folios/dominio/errores-folio';
import { claseDe, type MovimientoNuevo } from '../../../src/modulos/folios/dominio/movimiento';
import { quien, uuid } from '../reservas/reservas-en-memoria';
import { cuentaDe, foliosEnMemoria, HOY, pesos, RESERVA } from './folios-en-memoria';

/** Devolver dinero (#236): hasta lo que hay a favor, y una sola vez. */
const saldo = (r: Resultado<VistaFolio, ErrorFolio>) =>
  r.ok ? r.valor.totales.saldo.aTexto() : r.error.codigo;

/** Pagó $ 540.000 y canceló con un cobro de $ 108.000: tiene $ 432.000 a favor. */
async function cancelada() {
  const f = foliosEnMemoria();
  const pagar = (n: number, monto: bigint, saldoVisto: bigint, cuenta = 1) =>
    f.pagar.ejecutar(quien, {
      ...{ movimientoId: uuid(n), reservaId: RESERVA, medio: 'nequi', cuenta },
      ...{ monto: pesos(monto), saldoVisto: pesos(saldoVisto) },
    });
  const devolver = (
    n: number,
    monto: bigint,
    aFavorVisto: bigint,
    { cuenta = 1, autoriza = true } = {},
  ) =>
    f.devolver.ejecutar(
      quien,
      {
        ...{ movimientoId: uuid(n), reservaId: RESERVA, medio: 'efectivo', cuenta },
        ...{ monto: pesos(monto), aFavorVisto: pesos(aFavorVisto) },
      },
      autoriza,
    );
  const anular = (n: number) =>
    f.anular.ejecutar(
      quien,
      RESERVA,
      { movimientoId: uuid(n), tipo: 'pago', motivo: 'repetido' },
      { autoriza: true, tambienPropios: true },
    );
  await pagar(1, 540_000n, 540_000n);
  f.estado.cuenta = cuentaDe(HOY, { cancelacion: { penalidad: pesos(108_000n) } });
  return { ...f, devolverCon: f.devolver, pagar, devolver, anular };
}

describe('devolver', () => {
  it('deja la cuenta en cero, y el evento dice cuánto y cómo, sin signo', async () => {
    const f = await cancelada();
    const r = await f.devolver(2, 432_000n, 432_000n);
    expect(saldo(r)).toBe('0.00');
    expect(r.ok && r.valor.totales.pagos.aTexto()).toBe('108000.00');
    expect(f.movimientos.at(-1)).toMatchObject({ tipo: 'pago', anulacion: null });
    expect(f.eventos.at(-1)).toMatchObject({
      tipo: 'folios.devolucion-registrada',
      carga: { pago: pesos(432_000n), medio: 'efectivo', cuenta: 1, saldo: pesos(0n) },
    });
  });

  it('por partes, y nunca más de lo que queda', async () => {
    const f = await cancelada();
    expect(saldo(await f.devolver(2, 432_001n, 432_000n))).toBe('folio.devolucion_mayor_a_favor');
    expect(saldo(await f.devolver(2, 400_000n, 432_000n))).toBe('-32000.00');
    // Otra persona, con la pantalla de antes.
    expect(saldo(await f.devolver(3, 32_000n, 432_000n))).toBe('folio.a_favor_cambio');
    expect(saldo(await f.devolver(3, 32_000n, 32_000n))).toBe('0.00');
    expect(saldo(await f.devolver(4, 1n, 1n))).toBe('folio.a_favor_cambio');
  });

  it('repetirla no devuelve dos veces; el mismo id con otra cosa es otro pedido', async () => {
    const f = await cancelada();
    await f.devolver(2, 432_000n, 432_000n);
    const antes = f.eventos.length;
    expect(saldo(await f.devolver(2, 432_000n, 432_000n))).toBe('0.00');
    expect(f.eventos).toHaveLength(antes);
    expect(saldo(await f.devolver(2, 1n, 432_000n))).toBe('folio.id_en_uso');
    expect(saldo(await f.devolver(1, 540_000n, 432_000n))).toBe('folio.id_en_uso');
  });

  it('sin autorización, solo antes del día de entrada y si nadie debe', async () => {
    const f = await cancelada();
    const cancelacion = { penalidad: pesos(108_000n) };
    const sola = (n: number) => f.devolver(n, 1_000n, 432_000n, { autoriza: false });
    expect(saldo(await sola(2))).toBe('folio.devolver_pide_autorizacion');
    f.estado.cuenta = cuentaDe(sumarDias(HOY, 1), { cancelacion });
    expect(saldo(await sola(2))).toBe('-431000.00');
    // Llegó el día: su reintento responde, uno nuevo no.
    f.estado.cuenta = cuentaDe(HOY, { cancelacion });
    expect(saldo(await sola(2))).toBe('-431000.00');
    expect(saldo(await sola(3))).toBe('folio.devolver_pide_autorizacion');
  });

  it('el id de una anulación igual en todo no la hace pasar por hecha', async () => {
    const f = await cancelada();
    await f.anular(1);
    const r = await f.devolverCon.ejecutar(
      quien,
      {
        ...{ movimientoId: f.movimientos.at(-1)?.id ?? '', reservaId: RESERVA, medio: 'nequi' },
        ...{ cuenta: 1, monto: pesos(540_000n), aFavorVisto: pesos(540_000n) },
      },
      true,
    );
    expect(saldo(r)).toBe('folio.id_en_uso');
  });

  it('quien debe no recibe, aunque otra cuenta tenga a favor', async () => {
    const f = foliosEnMemoria();
    const cargos = [{ consumoId: null, porcentajes: [50, 50] }];
    await f.repartir.ejecutar(quien, RESERVA, { versionVista: 0, cargos });
    const pago = { reservaId: RESERVA, medio: 'nequi' as const, cuenta: 2 };
    await f.pagar.ejecutar(quien, {
      ...{ ...pago, movimientoId: uuid(1), monto: pesos(270_000n), saldoVisto: pesos(270_000n) },
    });
    f.estado.cuenta = cuentaDe(HOY, { noches: [{ fecha: HOY, precio: pesos(180_000n) }] });
    const devolver = (cuenta: number) =>
      f.devolver.ejecutar(
        quien,
        {
          ...{ ...pago, cuenta, movimientoId: uuid(2) },
          ...{ monto: pesos(180_000n), aFavorVisto: pesos(180_000n) },
        },
        true,
      );
    expect(saldo(await devolver(1))).toBe('folio.a_favor_cambio');
    expect(saldo(await devolver(2))).toBe('90000.00');
  });

  it('con cien pagos todavía se devuelve; con cien devoluciones, ya no', async () => {
    const f = await cancelada();
    for (let n = 0; n < 99; n += 1) f.movimientos.push({ ...f.movimientos[0]!, id: uuid(100 + n) });
    const aFavor = 540_000n * 100n - 108_000n;
    const primera = await f.devolver(2, 1_000n, aFavor);
    expect(primera.ok).toBe(true);
    const devuelta = f.movimientos.at(-1)!;
    for (let n = 0; n < 99; n += 1) f.movimientos.push({ ...devuelta, id: uuid(300 + n) });
    expect(saldo(await f.devolver(3, 1_000n, aFavor - 100_000n))).toBe('folio.lleno');
  });
});

describe('anular', () => {
  it('una devolución: vuelve a quedar a favor, y no se dice que era un pago', async () => {
    const f = await cancelada();
    await f.devolver(2, 432_000n, 432_000n);
    expect(saldo(await f.anular(2))).toBe('-432000.00');
    expect(f.eventos.at(-1)).toMatchObject({
      tipo: 'folios.devolucion-anulada',
      carga: { pago: pesos(432_000n), medio: 'efectivo' },
    });
  });

  it('un pago ya devuelto: el huésped debe lo que se le entregó', async () => {
    const f = await cancelada();
    await f.devolver(2, 432_000n, 432_000n);
    expect(saldo(await f.anular(1))).toBe('540000.00');
  });
});

it('la clase sale del signo y de si anula a otro', () => {
  const de = (tipo: 'consumo' | 'pago', monto: bigint, anula: boolean) =>
    claseDe({
      ...{ tipo, monto: pesos(monto) },
      anulacion: anula ? { anulaId: uuid(1), motivo: 'repetido' } : null,
    } as MovimientoNuevo);
  expect([de('pago', 1n, false), de('pago', -1n, true)]).toEqual(['pago', 'pago']);
  expect([de('pago', -1n, false), de('pago', 1n, true)]).toEqual(['devolucion', 'devolucion']);
  expect([de('consumo', 1n, false), de('consumo', -1n, true)]).toEqual(['consumo', 'consumo']);
});
