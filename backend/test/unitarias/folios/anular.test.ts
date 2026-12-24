import type { Resultado } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import type { VistaFolio } from '../../../src/modulos/folios/aplicacion/vista-folio';
import type { MotivoAnulacion } from '../../../src/modulos/folios/dominio/movimiento';
import type { ErrorFolio } from '../../../src/modulos/folios/dominio/errores-folio';
import { quien, uuid } from '../reservas/reservas-en-memoria';
import { cuentaDe, foliosEnMemoria, HOY, pesos, RESERVA } from './folios-en-memoria';

/** Anular un consumo o un pago equivocado (#87). */
const como = (r: Resultado<VistaFolio, ErrorFolio>) =>
  r.ok ? r.valor.totales.saldo.aTexto() : r.error.codigo;
/** Agua de $ 5.000 (1) y un pago de $ 300.000 por Nequi (2): faltan $ 245.000. */
async function conAnotaciones() {
  const f = foliosEnMemoria();
  const agua = {
    movimientoId: uuid(1),
    reservaId: RESERVA,
    concepto: 'Agua',
    monto: pesos(5_000n),
  };
  await f.cargar.ejecutar(quien, agua, false);
  const saldoVisto = pesos(545_000n);
  await f.pagar.ejecutar(quien, {
    ...{ movimientoId: uuid(2), reservaId: RESERVA, medio: 'nequi' as const },
    ...{ monto: pesos(300_000n), saldoVisto, cuenta: 1 },
  });
  const anular = (
    tipo: 'consumo' | 'pago',
    n: number,
    motivo: MotivoAnulacion = 'repetido',
    autoriza = true,
    tambienPropios = true,
  ) =>
    f.anular.ejecutar(
      quien,
      RESERVA,
      { movimientoId: uuid(n), tipo, motivo },
      { autoriza, tambienPropios },
    );
  return { ...f, agua, anular };
}

describe('anular', () => {
  it('un consumo baja lo que se debe, con otro renglón igual en contra', async () => {
    const f = await conAnotaciones();
    expect(como(await f.anular('consumo', 1, 'valor-equivocado'))).toBe('240000.00');
    expect(f.movimientos).toHaveLength(3);
    expect(f.movimientos[2]).toMatchObject({
      ...{ reservaId: RESERVA, tipo: 'consumo', concepto: 'Agua', medio: null },
      anulacion: { anulaId: uuid(1), motivo: 'valor-equivocado' },
    });
    expect(f.movimientos[2]?.monto.aTexto()).toBe('-5000.00');
  });

  it('un pago vuelve a deberse, y lo sigue diciendo el medio', async () => {
    const f = await conAnotaciones();
    expect(como(await f.anular('pago', 2, 'medio-equivocado'))).toBe('545000.00');
    expect(f.movimientos[2]).toMatchObject({ medio: 'nequi', concepto: null });
  });

  it('lo que recibió en su propia caja lo anula otra persona, salvo el dueño (#97)', async () => {
    const f = await conAnotaciones();
    f.suyos.add(uuid(1)).add(uuid(2));
    expect(como(await f.anular('pago', 2, 'repetido', true, false))).toBe('folio.anular_propio');
    expect(f.movimientos).toHaveLength(2);
    // Un consumo no es dinero de la caja.
    expect(como(await f.anular('consumo', 1, 'repetido', true, false))).toBe('240000.00');
    expect((await f.anular('pago', 2)).ok).toBe(true);
    // Repetir lo que ya se anuló no es anularlo otra vez.
    expect((await f.anular('pago', 2, 'repetido', true, false)).ok).toBe(true);
  });

  it('repetir el mismo pedido no lo anula dos veces; con otro motivo, avisa', async () => {
    const f = await conAnotaciones();
    await f.anular('pago', 2);
    expect(como(await f.anular('pago', 2))).toBe('545000.00');
    expect(como(await f.anular('pago', 2, 'otra-cuenta'))).toBe('folio.ya_anulado');
    expect([f.movimientos.length, f.eventos.length]).toEqual([3, 3]);
  });

  it('una anulación no se anula, y cada ruta solo ve lo suyo', async () => {
    const f = await conAnotaciones();
    await f.anular('pago', 2);
    const inverso = f.movimientos[2]?.id ?? '';
    const r = await f.anular('pago', Number(inverso.slice(-4)));
    expect(como(r)).toBe('folio.es_anulacion');
    expect(como(await f.anular('consumo', 2))).toBe('folio.movimiento_no_encontrado');
    expect(como(await f.anular('pago', 7))).toBe('folio.movimiento_no_encontrado');
  });

  it('se puede en una reserva que terminó o se canceló', async () => {
    const f = await conAnotaciones();
    f.estado.cuenta = cuentaDe('2026-10-01' as typeof HOY);
    expect(como(await f.anular('consumo', 1))).toBe('240000.00');
    f.estado.cuenta = cuentaDe(HOY, { cancelacion: { penalidad: pesos(108_000n) } });
    expect(como(await f.anular('pago', 2))).toBe('108000.00');
  });

  it('un consumo ya pagado o de una estadía que terminó lo anula quien puede anular pagos', async () => {
    const f = await conAnotaciones();
    f.estado.cuenta = cuentaDe('2026-10-01' as typeof HOY);
    const sin = () => f.anular('consumo', 1, 'repetido', false);
    expect(como(await sin())).toBe('folio.anular_pide_autorizacion');
    f.estado.cuenta = cuentaDe(HOY, { noches: [] });
    expect(como(await sin())).toBe('folio.anular_pide_autorizacion');
    expect(f.movimientos).toHaveLength(2);
    f.estado.cuenta = cuentaDe();
    expect(como(await sin())).toBe('240000.00');
    // Ya anulado: repetirlo solo lo confirma.
    f.estado.cuenta = cuentaDe('2026-10-01' as typeof HOY);
    expect(como(await sin())).toBe('240000.00');
  });

  it('se puede en una cuenta llena, y no le abre otro puesto', async () => {
    const f = await conAnotaciones();
    const otro = (n: number) =>
      f.cargar.ejecutar(quien, { ...f.agua, movimientoId: uuid(n) }, false);
    for (let n = 10; n < 409; n += 1) await otro(n);
    expect(como(await otro(500))).toBe('folio.lleno');
    expect((await f.anular('consumo', 1)).ok).toBe(true);
    expect(como(await otro(500))).toBe('folio.lleno');
  });

  it('enviar otra vez un consumo ya anulado no lo revive', async () => {
    const f = await conAnotaciones();
    await f.anular('consumo', 1);
    expect(como(await f.cargar.ejecutar(quien, f.agua, false))).toBe('240000.00');
    expect(f.movimientos).toHaveLength(3);
  });

  it('el evento dice cuánto, cómo y por qué, sin lo escrito a mano', async () => {
    const f = await conAnotaciones();
    await f.anular('consumo', 1, 'no-recibido');
    await f.anular('pago', 2, 'medio-equivocado');
    const eventos = JSON.stringify(f.eventos.slice(2));
    expect(JSON.parse(eventos)).toMatchObject([
      {
        tipo: 'folios.consumo-anulado',
        carga: { anulaId: uuid(1), consumo: '5000.00', motivoAnulacion: 'no-recibido' },
      },
      {
        tipo: 'folios.pago-anulado',
        carga: { pago: '300000.00', medio: 'nequi', saldo: '540000.00' },
      },
    ]);
    expect(eventos).not.toContain('Agua');
  });
});
