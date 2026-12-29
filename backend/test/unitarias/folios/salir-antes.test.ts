import { type Fecha, sumarDias } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import type { Cuenta } from '../../../src/modulos/folios/dominio/folio';
import type { Traslado } from '../../../src/modulos/folios/dominio/traslado';
import { quien, uuid } from '../reservas/reservas-en-memoria';
import { cuentaDe, foliosEnMemoria, HOY, pesos, RESERVA } from './folios-en-memoria';

const NOCHE = 180_000n;
const dia = (n: number) => sumarDias(HOY, n);

/** Tres noches desde `entrada`, con el check-in hecho ese día. */
function armar(entrada: Fecha, resto: Partial<Cuenta> = {}) {
  const m = foliosEnMemoria(cuentaDe(entrada, { primeraNoche: entrada, ...resto }));
  const codigo = (r: { ok: boolean; error?: { codigo: string } }) =>
    r.ok ? 'ok' : (r.error?.codigo ?? '');
  return {
    ...m,
    irse: async (salida: Fecha, noches: bigint, versionVista = 2) =>
      codigo(
        await m.salirAntes.ejecutar(quien, {
          ...{
            reservaId: RESERVA,
            salida,
            totalVisto: pesos(NOCHE * noches).aTexto(),
            versionVista,
          },
        }),
      ),
    salir: async (conPin = false) =>
      codigo(await m.cerrar.ejecutar(quien, { reservaId: RESERVA, salidaId: uuid(8401) }, conPin)),
    leer: async () => {
      const r = await m.consultar.ejecutar(quien, RESERVA, false);
      if (!r.ok) throw new Error(r.error.codigo);
      return r.valor;
    },
    pagar: async (monto: bigint) =>
      codigo(
        await m.pagar.ejecutar(quien, {
          ...{ movimientoId: uuid(8402), reservaId: RESERVA, medio: 'efectivo', cuenta: 1 },
          ...{ monto: pesos(monto), saldoVisto: pesos(monto) },
        }),
      ),
  };
}

/** Paga las noches que durmió y ninguna más (#102, ADR-0036). */
describe('irse antes de lo reservado', () => {
  it('se quitan las noches que no duerme, y ese mismo día hace el check-out', async () => {
    const m = armar(dia(-1));
    expect((await m.leer()).siSeVaHoy).toBe(HOY);
    expect(await m.irse(HOY, 1n)).toBe('ok');
    const { totales, saleDesde, siSeVaHoy } = await m.leer();
    expect([totales.saldo.aTexto(), saleDesde, siSeVaHoy]).toEqual(['180000.00', dia(-1), null]);
    expect(m.eventos.at(-1)).toMatchObject({
      tipo: 'folios.salida-anticipada',
      carga: { anterior: { salida: dia(2) }, nueva: { salida: HOY } },
    });
    expect(await m.pagar(NOCHE)).toBe('ok');
    expect(await m.salir()).toBe('ok');
  });

  it('si llegó hoy paga esta noche, y sale hoy, pero no con PIN', async () => {
    const m = armar(HOY);
    expect((await m.leer()).siSeVaHoy).toBe(dia(1));
    expect(await m.irse(dia(1), 1n)).toBe('ok');
    expect(await m.pagar(NOCHE)).toBe('ok');
    expect(await m.salir(true)).toBe('salida.antes_de_tiempo');
    expect(await m.salir()).toBe('ok');
  });

  it('quien llegó tarde paga desde que se le guardó la habitación', async () => {
    const m = armar(dia(-1), { primeraNoche: HOY });
    expect(await m.irse(HOY, 1n)).toBe('salida.cambio_la_cuenta');
    expect(await m.irse(dia(1), 2n)).toBe('ok');
    expect((await m.leer()).saleDesde).toBe(HOY);
  });

  it('repetirlo no quita más ni deja otro aviso', async () => {
    const m = armar(dia(-1));
    expect([await m.irse(HOY, 1n), await m.irse(HOY, 1n)]).toEqual(['ok', 'ok']);
    expect(m.eventos).toHaveLength(1);
  });

  it.each<[string, Fecha, Partial<Cuenta>]>([
    ['salida.sin_llegada', dia(-1), { primeraNoche: null }],
    ['salida.nada_por_quitar', dia(-3), {}],
    ['salida.nada_por_quitar', dia(-5), {}],
    ['folio.reserva_no_encontrada', dia(-1), { cancelacion: { penalidad: pesos(0n) } }],
    [
      'folio.estadia_cerrada',
      dia(-1),
      { cierre: { salidaId: uuid(8401), registradaEn: new Date(0) } },
    ],
  ])('%s', async (esperado, entrada, resto) => {
    const m = armar(entrada, resto);
    // Otra fecha u otro total: que no parezca un reintento.
    expect(await m.irse(HOY, 9n)).toBe(esperado);
    expect(m.eventos).toEqual([]);
  });

  it('con otra fecha u otro total no se quita nada', async () => {
    const m = armar(dia(-1));
    expect(await m.irse(dia(1), 2n)).toBe('salida.cambio_la_cuenta');
    expect(await m.irse(HOY, 2n)).toBe('salida.cambio_la_cuenta');
    expect(m.estado.cuenta.noches).toHaveLength(3);
  });

  it('un pedido viejo no quita las noches que después se le devolvieron', async () => {
    const m = armar(dia(-1), { version: 4 });
    expect(await m.irse(HOY, 1n)).toBe('salida.cambio_la_cuenta');
    expect(await m.irse(HOY, 1n, 4)).toBe('ok');
  });

  it('sin check-in no dice que sí, aunque la salida ya sea esa', async () => {
    const m = armar(dia(-1), { primeraNoche: null });
    expect(await m.irse(dia(2), 3n)).toBe('salida.sin_llegada');
  });

  it('mientras la deba una empresa no baja', async () => {
    const m = armar(dia(-1));
    m.traslados.push({ monto: pesos(NOCHE), cuenta: 1 } as Traslado);
    expect(await m.irse(HOY, 1n)).toBe('folio.deshacer_traslado');
  });
});
