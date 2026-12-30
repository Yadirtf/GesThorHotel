import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { CreditoDeCompaniaPg } from '../../src/modulos/companias/infraestructura/credito-de-compania-pg';
import { AnularPagoCompania } from '../../src/modulos/folios/aplicacion/anular-pago-compania';
import { RegistrarPagoCompania } from '../../src/modulos/folios/aplicacion/registrar-pago-compania';
import type { ComoPago } from '../../src/modulos/folios/dominio/lo-que-paga-una-empresa';
import { RepositorioPagosCompaniaPg } from '../../src/modulos/folios/infraestructura/repositorio-pagos-compania-pg';
import { alguien, conCaja, conteo, dicho, explicada } from './apoyo-caja';
import { noche } from './apoyo-cierre';
import { anular, cerrar, pagar } from './apoyo-cobros';
import { hotelNuevo, s } from './apoyo-habitaciones';
import { cajas, de, detalle, porDevolver, resumen } from './apoyo-informe-caja';
import { pesos } from './apoyo-repartos';
import { ejecutor, hotel } from './apoyo-reservas';
import { alojada, fiada, idNuevo, pasar } from './apoyo-traslados';

const pagos = new RepositorioPagosCompaniaPg(ejecutor, new CreditoDeCompaniaPg(ejecutor));
const reloj = { ahora: () => new Date() };
const registrar = new RegistrarPagoCompania(pagos, reloj);
const anularPago = new AnularPagoCompania(pagos, reloj, randomUUID);

const [HOY, NADA] = [noche(0), '0 0 0 0 0 0 0'];
const cerrada = async (...pedido: Parameters<typeof cerrar>) => {
  expect(dicho(await cerrar(...pedido))).toBe('cerrada');
};

describe('lo que recibió cada persona', () => {
  it('cobros, devoluciones, anulaciones y descuadres por medio; cuadra con el arqueo', async () => {
    const [ana, beto] = [await conCaja(50_000n), await conCaja()];
    const c = await porDevolver();
    await pagar(ana.quien, c, { monto: 100_000n });
    const nequi = await pagar(ana.quien, c, {
      ...{ monto: 145_001n, visto: 145_001n, medio: 'nequi' },
    });
    await c.cancelar();
    await c.devolver(ana.quien, 60_000n, 240_000n, 'efectivo');
    await c.devolver(beto.quien, 30_000n, 180_000n, 'tarjeta');

    // Con las dos abiertas todavía no se dice nada de ellas.
    const antes = await resumen(HOY, HOY);
    expect(antes.personas).toEqual([]);
    expect(antes.abiertas.cuantas).toBeGreaterThanOrEqual(2);
    expect(await detalle(ana.turnoId)).toBeNull();

    await cerrada(ana.quien, ana.turnoId, conteo({ efectivo: 89_000n, nequi: 146_001n }), [
      explicada('efectivo', -1_000n, 'cambio-mal-dado'),
      explicada('nequi', 1_000n),
    ]);
    await cerrada(beto.quien, beto.turnoId, conteo({ tarjeta: -30_000n }));
    // Después de cerrar: solo cambia lo anulado, nunca el arqueo.
    const otra = await alguien();
    expect((await anular(otra, c, nequi)).ok).toBe(true);

    const vista = await resumen(HOY, HOY);
    expect(vista.abiertas.cuantas).toBe(antes.abiertas.cuantas - 2);
    const suyo = (quien: { cuentaId: string }) =>
      vista.personas.find((p) => p.persona?.nombre === quien.cuentaId)!;
    expect(suyo(ana.quien).turnos).toBe(1);
    expect(de(suyo(ana.quien).medios, 'efectivo')).toBe('100000 0 60000 0 40000 1000 0');
    expect(de(suyo(ana.quien).medios, 'nequi')).toBe('145001 0 0 -145001 0 0 1000');
    expect(de(suyo(beto.quien).medios, 'tarjeta')).toBe('0 0 30000 0 -30000 0 0');
    expect(de(suyo(beto.quien).medios, 'efectivo')).toBe(NADA);

    const suya = (await detalle(ana.turnoId))!;
    expect(suya.medios).toEqual(suyo(ana.quien).medios);
    for (const { medio, neto } of suya.medios) {
      const r = suya.turno.cierre!.renglones.find((x) => x.medio === medio)!;
      const sinBase = medio === 'efectivo' ? r.esperado.restar(suya.turno.base) : r.esperado;
      expect(sinBase.sumar(r.anuladoDespues).aTexto(), medio).toBe(neto.aTexto());
    }
    expect(suya.devoluciones).toMatchObject([
      { medio: 'efectivo', deQuienCobro: true, anulada: false },
    ]);
    expect(suya.devoluciones[0]?.reserva).toBeGreaterThan(0);
    expect(suya.anulaciones).toMatchObject([
      { clase: 'pago', medio: 'nequi', persona: { nombre: otra.cuentaId }, de: { empresa: null } },
    ]);
    expect((await detalle(beto.turnoId))!.devoluciones).toMatchObject([{ deQuienCobro: false }]);
    const { turnos } = await cajas(HOY, HOY);
    expect(turnos.map((t) => [t.turno.id, t.devolucionesDeQuienCobro, t.anulaciones])).toEqual([
      [beto.turnoId, 0, 0],
      [ana.turnoId, 1, 1],
    ]);
  });

  it('la devolución anulada deja de ser señal, y de un movimiento viejo no se sabe quién fue', async () => {
    const ana = await conCaja();
    const c = await porDevolver();
    await pagar(ana.quien, c, { monto: 245_001n });
    await c.cancelar();
    const devuelta = await c.devolver(ana.quien, 240_000n, 240_000n, 'efectivo');
    await cerrada(ana.quien, ana.turnoId, conteo({ efectivo: 5_001n }));
    expect((await anular(await alguien(), c, devuelta)).ok).toBe(true);
    await s.admin.pool.query(
      'UPDATE movimientos_folio SET registrado_por = NULL WHERE anula_id = $1',
      [devuelta],
    );
    const suya = (await detalle(ana.turnoId))!;
    expect(de(suya.medios, 'efectivo')).toBe('245001 0 240000 240000 245001 0 0');
    expect(suya.devoluciones).toMatchObject([{ deQuienCobro: true, anulada: true }]);
    expect(suya.anulaciones).toMatchObject([{ clase: 'devolucion', persona: null }]);
    const [primera] = (await cajas(HOY, HOY)).turnos;
    expect(primera).toMatchObject({ devolucionesDeQuienCobro: 0, anulaciones: 1 });
  });
});

it('lo de las empresas: sus pagos en la caja, y lo que retuvieron aparte, con quién lo anotó', async () => {
  const [{ quien, turnoId }, { id }, empresa] = [await conCaja(), await alojada(), await fiada()];
  await pasar(id, empresa);
  const anotar = async (monto: bigint, como: ComoPago, queda: bigint) => {
    const pagoId = idNuevo();
    const pedido = { pagoId, companiaId: empresa, monto: pesos(monto), ...como };
    const r = await registrar.ejecutar(quien, { ...pedido, saldoVisto: pesos(queda + monto) });
    expect(r.ok && r.valor.aTexto()).toBe(`${queda}.00`);
    return pagoId;
  };
  const pagoId = await anotar(200_000n, { medio: 'transferencia', retencion: null }, 40_000n);
  await anotar(10_000n, { medio: null, retencion: 'reteica' }, 30_000n);
  const mala = await anotar(6_000n, { medio: null, retencion: 'reteica' }, 24_000n);
  await anotar(4_000n, { medio: null, retencion: 'reteiva' }, 20_000n);
  const otra = await alguien();
  for (const cual of [mala, pagoId]) {
    const pedido = { companiaId: empresa, pagoId: cual, motivo: 'repetido' } as const;
    expect((await anularPago.ejecutar(otra, pedido, false)).ok).toBe(true);
  }
  await cerrada(quien, turnoId);
  const suya = (await detalle(turnoId))!;
  expect(de(suya.medios, 'transferencia')).toBe('0 200000 0 -200000 0 0 0');
  expect(suya.anulaciones).toMatchObject([
    { clase: 'pago-empresa', persona: { nombre: otra.cuentaId }, de: { reserva: null } },
  ]);
  const { retenciones, hayMasRetenciones } = await resumen(HOY, HOY);
  const nombre = suya.anulaciones[0]?.de.empresa;
  expect(nombre).toMatch(/^Andinos/);
  expect(
    retenciones
      .filter((r) => r.empresa.companiaId === empresa)
      .map((r) => [
        r.retencion,
        r.persona?.nombre,
        r.cuantas,
        r.vigente.aTexto(),
        r.anulado.aTexto(),
      ]),
  ).toEqual([
    ['reteica', quien.cuentaId, 2, '10000.00', '6000.00'],
    ['reteiva', quien.cuentaId, 1, '4000.00', '0.00'],
  ]);
  expect(hayMasRetenciones).toBe(false);
});

it('otra sede y otro hotel no ven nada de esta', async () => {
  const { quien, turnoId } = await conCaja();
  const c = await porDevolver();
  const nequi = await pagar(quien, c, { monto: 245_001n, medio: 'nequi' });
  await c.cancelar();
  await c.devolver(quien, 1_000n, 240_000n, 'tarjeta');
  expect((await anular(await alguien(), c, nequi)).ok).toBe(true);
  await cerrada(quien, turnoId, conteo({ tarjeta: -1_000n }));
  const otro = await hotelNuevo();
  for (const ajeno of [hotel.playa, otro.centro]) {
    expect(await detalle(turnoId, ajeno)).toBeNull();
    expect((await cajas(noche(-30), HOY, ajeno)).turnos).toEqual([]);
    const vista = await resumen(noche(-30), HOY, ajeno);
    expect(vista).toMatchObject({
      abiertas: { cuantas: 0, desde: null },
      ...{ personas: [], retenciones: [], anuladoDeAntes: [] },
    });
  }
});
