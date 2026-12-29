import type { Dinero } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import { uuid } from '../reservas/reservas-en-memoria';
import { ANDINOS, OTRA } from './apoyo-trasladar';
import { pagosEnMemoria } from './pagos-compania-en-memoria';

const RETUVO = { medio: null, retencion: 'reteica' } as const;

describe('anotar lo que paga una empresa (#101)', () => {
  it('baja lo que debe en la sede y dice cuánto queda; repetido, no baja dos veces', async () => {
    const m = pagosEnMemoria();
    expect(await m.pagar(1, 500_000n)).toBe('40000.00');
    expect(await m.pagar(1, 500_000n)).toBe('40000.00');
    expect(m.pagos).toHaveLength(1);
    expect(await m.pagar(2, 40_000n, 40_000n, RETUVO)).toBe('0.00');
    expect(m.eventos.map((e) => [e.tipo, Object.keys(e.carga as object)])).toEqual([
      [
        'folios.pago-de-empresa-registrado',
        ['companiaId', 'pagoId', 'pago', 'medio', 'saldoEnSede'],
      ],
      ['folios.retencion-registrada', ['companiaId', 'pagoId', 'pago', 'retencion', 'saldoEnSede']],
    ]);
  });

  it('el mismo id con otros datos no; y si ya se anuló, no dice que quedó', async () => {
    const m = pagosEnMemoria();
    await m.pagar(1, 500_000n);
    for (const otro of [{ medio: 'nequi', retencion: null }, RETUVO] as const)
      expect(await m.pagar(1, 500_000n, 40_000n, otro)).toBe('folio.id_en_uso');
    expect(await m.pagar(1, 400_000n)).toBe('folio.id_en_uso');
    await m.quitar(1);
    expect(await m.pagar(1, 500_000n)).toBe('folio.ya_anulado');
    // El id de una anulación tampoco sirve para un pago.
    const inverso = m.pagos[1]!.id;
    expect(await m.pagar(2, 1n, 540_000n, { pagoId: inverso })).toBe('folio.id_en_uso');
  });

  it.each<[string, bigint, bigint, object]>([
    ['folio.deuda_cambio', 1_000n, 539_999n, {}],
    ['folio.pago_mayor_a_la_deuda', 540_001n, 540_000n, {}],
    ['folio.empresa_no_encontrada', 1_000n, 540_000n, { companiaId: OTRA }],
    ['folio.retencion_excesiva', 81_001n, 540_000n, RETUVO],
  ])('%s: no se anota nada', async (codigo, monto, saldo, resto) => {
    const m = pagosEnMemoria();
    expect(await m.pagar(1, monto, saldo, resto)).toBe(codigo);
    expect([m.pagos, m.eventos]).toEqual([[], []]);
  });

  it('las retenciones suman entre ellas hasta el 15 %; una anulada libera su parte', async () => {
    const m = pagosEnMemoria();
    expect(await m.pagar(1, 81_000n, 540_000n, RETUVO)).toBe('459000.00');
    const otra = { medio: null, retencion: 'retefuente' } as const;
    expect(await m.pagar(2, 1n, 459_000n, otra)).toBe('folio.retencion_excesiva');
    await m.quitar(1);
    expect(await m.pagar(3, 81_000n, 540_000n, otra)).toBe('459000.00');
  });

  it('sin caja no se recibe dinero, pero lo retenido sí se anota', async () => {
    const m = pagosEnMemoria();
    m.estado.conCaja = false;
    expect(await m.pagar(1, 1_000n)).toBe('folio.caja_cerrada');
    // Primero lo que de todas formas no se podía.
    expect(await m.pagar(1, 1_000n, 1n)).toBe('folio.deuda_cambio');
    expect(await m.pagar(1, 1_000n, 540_000n, RETUVO)).toBe('539000.00');
  });
});

describe('anular lo que se anotó mal', () => {
  it('vuelve a deberlo; repetido, no lo sube dos veces; con otro motivo, ya estaba', async () => {
    const m = pagosEnMemoria();
    await m.pagar(1, 500_000n);
    expect(await m.quitar(1)).toBe('540000.00');
    expect(await m.quitar(1)).toBe('540000.00');
    expect(await m.quitar(1, 'no-recibido')).toBe('folio.ya_anulado');
    expect(m.pagos).toHaveLength(2);
    expect(m.eventos[1]).toMatchObject({
      tipo: 'folios.pago-de-empresa-anulado',
      carga: { companiaId: ANDINOS, anulaId: uuid(1), motivoAnulacion: 'repetido' },
    });
    expect((m.eventos[1]!.carga as { pago: Dinero }).pago.aTexto()).toBe('500000.00');
    m.pagos.length = 0;
    await m.pagar(3, 1_000n, 540_000n, RETUVO);
    expect(await m.quitar(3, 'impuesto-equivocado')).toBe('540000.00');
    expect(m.eventos.at(-1)?.tipo).toBe('folios.retencion-anulada');
  });

  it('uno que no existe, de otra empresa, una anulación o con un motivo que no le va', async () => {
    const m = pagosEnMemoria();
    await m.pagar(1, 1_000n);
    await m.pagar(2, 1_000n, 539_000n, RETUVO);
    expect(await m.quitar(9)).toBe('folio.pago_no_encontrado');
    expect(await m.quitar(1, 'repetido', { companiaId: OTRA })).toBe('folio.empresa_no_encontrada');
    expect(await m.quitar(1, 'impuesto-equivocado')).toBe('folio.motivo_invalido');
    expect(await m.quitar(2, 'medio-equivocado')).toBe('folio.motivo_invalido');
    await m.quitar(1);
    m.pagos[2] = { ...m.pagos[2]!, id: uuid(3) };
    expect(await m.quitar(3)).toBe('folio.es_anulacion');
  });

  it('lo de su propia caja lo anula otra persona; de una archivada, nadie', async () => {
    const m = pagosEnMemoria();
    await m.pagar(1, 1_000n);
    m.suyos.add(uuid(1));
    expect(await m.quitar(1, 'repetido', { propios: false })).toBe('folio.anular_propio');
    m.estado.archivada = true;
    // No le pide reactivarla a quien de todas formas no podría.
    expect(await m.quitar(1, 'repetido', { propios: false })).toBe('folio.anular_propio');
    expect(await m.quitar(1)).toBe('folio.pago_de_archivada');
    expect(m.pagos).toHaveLength(1);
  });
});
