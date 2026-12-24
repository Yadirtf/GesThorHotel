import type { Resultado } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import type { VistaFolio } from '../../../src/modulos/folios/aplicacion/vista-folio';
import type { ErrorFolio } from '../../../src/modulos/folios/dominio/errores-folio';
import type { RepartoDeCargo } from '../../../src/modulos/folios/dominio/reparto';
import { quien, uuid } from '../reservas/reservas-en-memoria';
import { cuentaDe, foliosEnMemoria, HOY, pesos, RESERVA } from './folios-en-memoria';

/** Dividir la cuenta (#96): quién paga cada cargo. */
type Respuesta = Resultado<VistaFolio, ErrorFolio>;
/** Los saldos de las cuentas en uso. */
const saldos = (r: Respuesta) =>
  r.ok
    ? r.valor.subcuentas.slice(0, r.valor.cuentasEnUso).map((s) => s.saldo.aTexto())
    : r.error.codigo;
const hospedaje = (...porcentajes: number[]): RepartoDeCargo => ({ consumoId: null, porcentajes });

/** Tres noches, $ 540.000, y un agua (1) de $ 5.001. */
async function conAgua() {
  const f = foliosEnMemoria();
  await f.cargar.ejecutar(
    quien,
    {
      ...{ movimientoId: uuid(1), reservaId: RESERVA },
      ...{ concepto: 'Agua', monto: pesos(5_001n) },
    },
    false,
  );
  const repartir = (versionVista: number, ...cargos: RepartoDeCargo[]) =>
    f.repartir.ejecutar(quien, RESERVA, { versionVista, cargos });
  const pagar = (n: number, cuenta: number, monto: bigint, saldoVisto: bigint) =>
    f.pagar.ejecutar(quien, {
      ...{ movimientoId: uuid(n), reservaId: RESERVA, medio: 'nequi', cuenta },
      ...{ monto: pesos(monto), saldoVisto: pesos(saldoVisto) },
    });
  const anular = (tipo: 'consumo' | 'pago', n: number, autoriza = true) =>
    f.anular.ejecutar(
      quien,
      RESERVA,
      { movimientoId: uuid(n), tipo, motivo: 'repetido' },
      { autoriza, tambienPropios: true },
    );
  return {
    ...f,
    conOtra: f.repartir,
    repartir,
    pagar,
    anular,
    agua: (...porcentajes: number[]) => ({ consumoId: uuid(1), porcentajes }),
  };
}

describe('repartir', () => {
  it('mueve el hospedaje a otra cuenta y el total no cambia', async () => {
    const f = await conAgua();
    const r = await f.repartir(0, hospedaje(0, 100));
    expect(saldos(r)).toEqual(['5001.00', '540000.00']);
    expect(r.ok && r.valor.totales.saldo.aTexto()).toBe('545001.00');
    expect(f.eventos.at(-1)).toMatchObject({
      tipo: 'folios.cuenta-repartida',
      carga: {
        ...{ version: 1, cuentasAntes: 1, cuentas: 2 },
        hospedaje: { antes: [100, 0, 0, 0, 0], ahora: [0, 100, 0, 0, 0] },
        consumos: 0,
      },
    });
  });

  it('divide por porcentaje sin perder un peso, entre cinco también', async () => {
    const f = await conAgua();
    expect(saldos(await f.repartir(0, hospedaje(50, 50), f.agua(50, 50)))).toEqual([
      '272501.00',
      '272500.00',
    ]);
    const cinco = [20, 20, 20, 20, 20];
    expect(saldos(await f.repartir(1, hospedaje(...cinco), f.agua(...cinco)))).toEqual([
      ...['109001.00', '109000.00', '109000.00', '109000.00', '109000.00'],
    ]);
  });

  it('repetirlo no escribe nada, aunque la pantalla sea vieja', async () => {
    const f = await conAgua();
    await f.repartir(0, hospedaje(50, 50));
    const antes = f.eventos.length;
    expect(saldos(await f.repartir(0, hospedaje(50, 50, 0)))).toEqual(['275001.00', '270000.00']);
    expect(f.eventos).toHaveLength(antes);
    expect(f.estado.repartos.version).toBe(1);
  });

  it('otro reparto desde una pantalla vieja no pisa el de otra persona', async () => {
    const f = await conAgua();
    await f.repartir(0, hospedaje(50, 50));
    expect(saldos(await f.repartir(0, f.agua(0, 100)))).toBe('folio.reparto_cambio');
  });

  it('vuelve a una sola cuenta', async () => {
    const f = await conAgua();
    await f.repartir(0, hospedaje(50, 50), f.agua(0, 100));
    expect(saldos(await f.repartir(1, hospedaje(100), f.agua(100)))).toEqual(['545001.00']);
  });

  it.each([
    ['suma 99', [hospedaje(50, 49)]],
    ['suma 100 con un negativo', [hospedaje(150, -50)]],
    ['con decimales', [hospedaje(33.5, 66.5)]],
    ['en seis cuentas', [hospedaje(50, 10, 10, 10, 10, 10)]],
    ['sin nadie', [hospedaje()]],
    ['el mismo cargo dos veces', [hospedaje(0, 100), hospedaje(50, 50)]],
  ])('%s: no', async (_, cargos) => {
    const f = await conAgua();
    expect(saldos(await f.repartir(0, ...cargos))).toBe('folio.reparto_invalido');
  });

  it('ni un pago, ni una anulación, ni lo de otra cuenta se reparten; todos o ninguno', async () => {
    const f = await conAgua();
    await f.pagar(2, 1, 1_000n, 545_001n);
    for (const n of [2, 77]) {
      const otro = { consumoId: uuid(n), porcentajes: [0, 100] };
      expect(saldos(await f.repartir(0, hospedaje(0, 100), otro))).toBe(
        'folio.movimiento_no_encontrado',
      );
    }
    await f.anular('consumo', 1);
    expect(saldos(await f.repartir(0, f.agua(0, 100)))).toBe('folio.ya_anulado');
    expect(f.estado.repartos.version).toBe(0);
  });

  it('tras cambiarla demasiadas veces ya no se reparte, y lo dice', async () => {
    const f = await conAgua();
    f.estado.repartos = { ...f.estado.repartos, version: 200 };
    expect(saldos(await f.repartir(200, hospedaje(0, 100)))).toBe('folio.reparto_tope');
  });

  it('una reserva que no está no se reparte', async () => {
    const f = await conAgua();
    const pedido = { versionVista: 0, cargos: [hospedaje(0, 100)] };
    expect(saldos(await f.conOtra.ejecutar(quien, uuid(9), pedido))).toBe(
      'folio.reserva_no_encontrada',
    );
  });
});

describe('cobrarle a cada cuenta', () => {
  it('el saldo visto y el tope son los suyos', async () => {
    const f = await conAgua();
    await f.repartir(0, hospedaje(0, 100));
    expect(saldos(await f.pagar(2, 1, 6_000n, 5_001n))).toBe('folio.pago_mayor_al_saldo');
    expect(saldos(await f.pagar(2, 2, 540_000n, 545_001n))).toBe('folio.saldo_cambio');
    expect(saldos(await f.pagar(2, 2, 540_000n, 540_000n))).toEqual(['5001.00', '0.00']);
    // El mismo id para otra cuenta es otro pedido.
    expect(saldos(await f.pagar(2, 1, 540_000n, 540_000n))).toBe('folio.id_en_uso');
    expect(saldos(await f.pagar(3, 5, 1n, 1n))).toBe('folio.saldo_cambio');
  });

  it('repartir no deja dinero a favor de quien ya pagó', async () => {
    const f = await conAgua();
    await f.repartir(0, hospedaje(50, 50));
    await f.pagar(2, 2, 270_000n, 270_000n);
    expect(saldos(await f.repartir(1, hospedaje(100)))).toBe('folio.reparto_deja_a_favor');
    expect(saldos(await f.repartir(1, hospedaje(0, 100)))).toEqual(['5001.00', '270000.00']);
    // Anulado el pago, ya se puede juntar.
    await f.anular('pago', 2);
    expect(f.movimientos.at(-1)?.cuenta).toBe(2);
    expect(saldos(await f.repartir(2, hospedaje(100)))).toEqual(['545001.00']);
  });

  it('si ya estaba a favor, se puede arreglar pero no empeorar', async () => {
    const f = await conAgua();
    await f.repartir(0, hospedaje(50, 50));
    await f.pagar(2, 2, 270_000n, 270_000n);
    f.estado.cuenta = cuentaDe(HOY, { noches: [{ fecha: HOY, precio: pesos(180_000n) }] });
    expect(saldos(await f.repartir(1, hospedaje(60, 40)))).toBe('folio.reparto_deja_a_favor');
    expect(saldos(await f.repartir(1, hospedaje(0, 100)))).toEqual(['5001.00', '-90000.00']);
  });

  it('el cobro por cancelar sigue el reparto del hospedaje', async () => {
    const f = await conAgua();
    await f.repartir(0, hospedaje(0, 100));
    f.estado.cuenta = cuentaDe(HOY, { cancelacion: { penalidad: pesos(108_000n) } });
    expect(saldos(await f.repartir(1, hospedaje(50, 50)))).toEqual(['59001.00', '54000.00']);
  });

  it('quitar un consumo que otra cuenta ya pagó pide autorización, aunque la 1 deba', async () => {
    const f = await conAgua();
    await f.repartir(0, f.agua(0, 100));
    await f.pagar(2, 2, 5_001n, 5_001n);
    expect(saldos(await f.anular('consumo', 1, false))).toBe('folio.anular_pide_autorizacion');
    expect(saldos(await f.anular('consumo', 1))).toEqual(['540000.00', '-5001.00']);
  });
});
