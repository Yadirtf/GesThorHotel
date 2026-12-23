import { type Fecha, type Resultado, sumarDias } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import type { VistaFolio } from '../../../src/modulos/folios/aplicacion/vista-folio';
import type { ErrorFolio } from '../../../src/modulos/folios/dominio/errores-folio';
import { totalesDe } from '../../../src/modulos/folios/dominio/folio';
import { quien, uuid } from '../reservas/reservas-en-memoria';
import { cuentaDe, foliosEnMemoria, HOY, pesos, RESERVA } from './folios-en-memoria';

const como = (r: Resultado<VistaFolio, ErrorFolio>) =>
  r.ok ? r.valor.totales.saldo.aTexto() : r.error.codigo;
const consumo = (n: number, resto: object = {}) => ({
  ...{ movimientoId: uuid(n), reservaId: RESERVA, concepto: '2 gaseosas', monto: pesos(12_000n) },
  ...resto,
});
const pago = (n: number, monto: bigint, saldoVisto: bigint) => ({
  ...{ movimientoId: uuid(n), reservaId: RESERVA, medio: 'nequi' as const },
  ...{ monto: pesos(monto), saldoVisto: pesos(saldoVisto) },
});

describe('lo que falta por pagar', () => {
  it('suma noches y consumos, y resta pagos', async () => {
    const f = foliosEnMemoria();
    expect(como(await f.consultar.ejecutar(quien, RESERVA, false))).toBe('540000.00');
    expect(como(await f.cargar.ejecutar(quien, consumo(1), false))).toBe('552000.00');
    expect(como(await f.pagar.ejecutar(quien, pago(2, 200_000n, 552_000n)))).toBe('352000.00');
    expect(como(await f.pagar.ejecutar(quien, pago(3, 352_000n, 352_000n)))).toBe('0.00');
  });

  it('si se cancela cobra la penalidad y no las noches, y lo ya pagado queda a favor', async () => {
    const f = foliosEnMemoria();
    await f.pagar.ejecutar(quien, pago(1, 300_000n, 540_000n));
    f.estado.cuenta = cuentaDe(HOY, { cancelacion: { penalidad: pesos(108_000n) } });
    const r = await f.consultar.ejecutar(quien, RESERVA, false);
    expect(como(r)).toBe('-192000.00');
    expect(r.ok && r.valor.totales.alojamiento.esCero()).toBe(true);
    expect(como(await f.pagar.ejecutar(quien, pago(2, 1n, 540_000n)))).toBe('folio.saldo_cambio');
  });

  it('un movimiento en contra resta: así se anulará (#87)', () => {
    const base = { reservaId: RESERVA, registradoEn: new Date() };
    const agua = { ...base, tipo: 'consumo', concepto: 'Agua', medio: null } as const;
    const { consumos } = totalesDe(cuentaDe(), [
      { ...agua, id: uuid(1), monto: pesos(5_000n) },
      { ...agua, id: uuid(2), monto: pesos(-5_000n) },
    ]);
    expect(consumos.esCero()).toBe(true);
  });
});

describe('consumos', () => {
  it.each([
    [1, 'folio.no_admite_consumos'],
    [0, '552000.00'],
    [-4, '552000.00'],
    [-5, 'folio.no_admite_consumos'],
  ])('con la entrada a %i días de hoy: %s', async (dias, esperado) => {
    const f = foliosEnMemoria(cuentaDe(sumarDias(HOY, dias)));
    expect(como(await f.cargar.ejecutar(quien, consumo(1), false))).toBe(esperado);
  });

  it('cuenta el día de Bogotá, no el de UTC', async () => {
    const f = foliosEnMemoria(cuentaDe('2026-12-23' as Fecha), '2026-12-23T03:00:00Z');
    const r = await f.cargar.ejecutar(quien, consumo(1), false);
    expect(como(r)).toBe('folio.no_admite_consumos');
  });

  it.each(['', ' a ', 'x'.repeat(81), '\u200b\u200b\u200b'])('no acepta %j', async (concepto) => {
    const r = await foliosEnMemoria().cargar.ejecutar(quien, consumo(1, { concepto }), false);
    expect(como(r)).toBe('folio.concepto_invalido');
  });

  it('frena un valor de más de $ 100.000.000', async () => {
    const caro = consumo(1, { monto: pesos(100_000_001n) });
    const r = await foliosEnMemoria().cargar.ejecutar(quien, caro, false);
    expect(como(r)).toBe('folio.monto_invalido');
  });

  it('a una cancelada no se le agregan, y con PIN ni se ve', async () => {
    const f = foliosEnMemoria(cuentaDe(HOY, { cancelacion: { penalidad: pesos(0n) } }));
    expect(como(await f.cargar.ejecutar(quien, consumo(1), false))).toBe(
      'folio.no_admite_consumos',
    );
    const conPin = [
      await f.cargar.ejecutar(quien, consumo(1), true),
      await f.consultar.ejecutar(quien, RESERVA, true),
    ];
    expect(conPin.map(como)).toEqual(Array(2).fill('folio.reserva_no_encontrada'));
  });

  it('con PIN, repetir uno que sí quedó lo dice aunque la reserva ya se haya cancelado', async () => {
    const f = foliosEnMemoria();
    await f.cargar.ejecutar(quien, consumo(1), true);
    f.estado.cuenta = cuentaDe(HOY, { cancelacion: { penalidad: pesos(0n) } });
    expect(como(await f.cargar.ejecutar(quien, consumo(1), true))).toBe('12000.00');
    expect(como(await f.cargar.ejecutar(quien, consumo(1, { concepto: 'Otro' }), true))).toBe(
      'folio.reserva_no_encontrada',
    );
  });

  it('caben 400, y el reintento del último responde', async () => {
    const f = foliosEnMemoria();
    for (let n = 1; n <= 400; n += 1) await f.cargar.ejecutar(quien, consumo(n), false);
    expect(como(await f.cargar.ejecutar(quien, consumo(401), false))).toBe('folio.lleno');
    expect(como(await f.cargar.ejecutar(quien, consumo(400), false))).toBe('5340000.00');
  });
});

describe('pagos', () => {
  it('no se guarda si lo que falta cambió, ni por más de lo que falta', async () => {
    const f = foliosEnMemoria();
    expect(como(await f.pagar.ejecutar(quien, pago(1, 100n, 1n)))).toBe('folio.saldo_cambio');
    expect(como(await f.pagar.ejecutar(quien, pago(1, 540_001n, 540_000n)))).toBe(
      'folio.pago_mayor_al_saldo',
    );
    expect([f.movimientos, f.eventos]).toEqual([[], []]);
  });

  it('dos personas no anotan el mismo pago', async () => {
    const f = foliosEnMemoria();
    await f.pagar.ejecutar(quien, pago(1, 100_000n, 540_000n));
    const r = await f.pagar.ejecutar(quien, pago(2, 100_000n, 540_000n));
    expect(como(r)).toBe('folio.saldo_cambio');
  });

  it('repetir el mismo no lo anota dos veces; con otros datos, avisa', async () => {
    const f = foliosEnMemoria();
    const uno = pago(1, 540_000n, 540_000n);
    expect(como(await f.pagar.ejecutar(quien, uno))).toBe('0.00');
    expect(como(await f.pagar.ejecutar(quien, uno))).toBe('0.00');
    for (const otro of [
      { ...uno, medio: 'efectivo' as const },
      { ...uno, monto: pesos(1n) },
    ]) {
      expect(como(await f.pagar.ejecutar(quien, otro))).toBe('folio.id_en_uso');
    }
    expect([f.movimientos.length, f.eventos.length]).toEqual([1, 1]);
  });

  it.each([30, -30])('se puede con la entrada a %i días de hoy', async (dias) => {
    const f = foliosEnMemoria(cuentaDe(sumarDias(HOY, dias)));
    expect(como(await f.pagar.ejecutar(quien, pago(1, 100_000n, 540_000n)))).toBe('440000.00');
  });
});

it('el evento dice cuánto y cómo, y no repite lo escrito a mano', async () => {
  const f = foliosEnMemoria();
  await f.cargar.ejecutar(quien, consumo(1), false);
  await f.pagar.ejecutar(quien, pago(2, 552_000n, 552_000n));
  const eventos = JSON.stringify(f.eventos);
  expect(JSON.parse(eventos)).toMatchObject([
    {
      tipo: 'folios.consumo-cargado',
      carga: { numero: 1001, consumo: '12000.00', saldo: '552000.00' },
    },
    {
      tipo: 'folios.pago-registrado',
      carga: { pago: '552000.00', medio: 'nequi', saldo: '0.00' },
    },
  ]);
  expect(eventos).not.toContain('gaseosas');
});
