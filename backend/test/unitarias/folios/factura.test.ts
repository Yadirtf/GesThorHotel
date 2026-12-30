import { describe, expect, it } from 'vitest';
import { vistaDe } from '../../../src/modulos/folios/aplicacion/vista-folio';
import type { Cuenta } from '../../../src/modulos/folios/dominio/folio';
import type { MovimientoNuevo } from '../../../src/modulos/folios/dominio/movimiento';
import { type Repartos, SIN_DIVIDIR } from '../../../src/modulos/folios/dominio/reparto';
import type { Traslado } from '../../../src/modulos/folios/dominio/traslado';
import { uuid } from '../reservas/reservas-en-memoria';
import { cuentaDe, HOY, pesos, RESERVA } from './folios-en-memoria';

const CERRADA: Partial<Cuenta> = {
  cierre: { salidaId: uuid(8201), registradaEn: new Date(`${HOY}T15:00:00Z`) },
};
const CANCELADA: Partial<Cuenta> = { cancelacion: { penalidad: pesos(108_000n) } };
let ids = 8400;
const de = (tipo: 'consumo' | 'pago', monto: bigint, anulaId?: string): MovimientoNuevo =>
  ({
    ...{ id: uuid((ids += 1)), reservaId: RESERVA, tipo, monto: pesos(monto), cuenta: 1 },
    ...(tipo === 'pago'
      ? { medio: 'efectivo', concepto: null }
      : { medio: null, concepto: 'Agua' }),
    anulacion: anulaId ? { anulaId, motivo: 'repetido' } : null,
  }) as MovimientoNuevo;

/** Qué cuentas dicen que su factura está pendiente. */
function conFactura(
  cuenta: Partial<Cuenta>,
  movimientos: readonly MovimientoNuevo[] = [],
  { repartos = SIN_DIVIDIR, traslados = [] as readonly Traslado[] } = {},
): readonly number[] {
  const registradoEn = new Date(`${HOY}T14:00:00Z`);
  const vista = vistaDe(
    {
      cuenta: cuentaDe(HOY, cuenta),
      movimientos: movimientos.map((m) => ({ ...m, registradoEn })),
      ...{ repartos, traslados, integracion: 'pendiente' },
    },
    HOY,
  );
  const conEllas = vista.subcuentas.filter(({ factura }) => factura !== null);
  expect(conEllas.every((s) => s.factura?.estado === 'pendiente_integracion')).toBe(true);
  return conEllas.map(({ numero }) => numero);
}
const mitades = (...partes: number[]): Repartos => ({
  ...SIN_DIVIDIR,
  ...{ version: 1, porCargo: new Map([[null, partes]]) },
});

/** Cuándo hay una factura por hacer (#107, ADR-0041). */
describe('la factura de cada cuenta', () => {
  it('sin check-out no hay, aunque ya esté todo pagado', () => {
    expect(conFactura({}, [de('pago', 540_000n)])).toEqual([]);
  });

  it('con check-out sí; anular después un pago no la quita', () => {
    const pago = de('pago', 540_000n);
    expect(conFactura(CERRADA, [pago])).toEqual([1]);
    expect(conFactura(CERRADA, [pago, de('pago', -540_000n, pago.id)])).toEqual([1]);
  });

  it('dividida: solo las que tienen cargos', () => {
    expect(conFactura(CERRADA, [], { repartos: mitades(50, 0, 50) })).toEqual([1, 3]);
  });

  it('a cargo de una empresa, también', () => {
    const traslado = { cuenta: 1, monto: pesos(540_000n), anulacion: null } as unknown as Traslado;
    expect(conFactura(CERRADA, [], { traslados: [traslado] })).toEqual([1]);
    expect(conFactura({}, [], { traslados: [traslado] })).toEqual([]);
  });

  it('sin nada que cobrar, ninguna: ni con el único consumo anulado', () => {
    const agua = de('consumo', 5_000n);
    const sinNoches = { ...CERRADA, noches: [] };
    expect(conFactura(sinNoches, [agua])).toEqual([1]);
    expect(conFactura(sinNoches, [agua, de('consumo', -5_000n, agua.id)])).toEqual([]);
  });

  it('cancelada con cobro: solo cuando no debe nada', () => {
    expect(conFactura(CANCELADA)).toEqual([]);
    expect(conFactura(CANCELADA, [de('pago', 107_999n)])).toEqual([]);
    expect(conFactura(CANCELADA, [de('pago', 108_000n)])).toEqual([1]);
    // Pagó de más: lo que sobra se le devuelve, y la factura es del cobro.
    expect(conFactura(CANCELADA, [de('pago', 540_000n)])).toEqual([1]);
    expect(conFactura({ cancelacion: { penalidad: pesos(0n) } })).toEqual([]);
  });
});
