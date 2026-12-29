import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import {
  contextoDe,
  type Solicitante,
} from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import type { Medio } from '../../src/modulos/folios/dominio/movimiento';
import { caja, conCaja, conteo, dicho } from './apoyo-caja';
import { cerrar } from './apoyo-cobros';
import { codigo } from './apoyo-habitaciones';
import { ejecutor, hotel } from './apoyo-reservas';
import { alojada, cartera, companias, devolver, fiada, idNuevo, pasar } from './apoyo-traslados';

/** Lo que pagan las empresas ya cuenta en la deuda, el estado de cuenta y la caja (#101, ADR-0034). */
type Por = { medio: Medio } | { retencion: 'retefuente' | 'reteica' };
async function anotar(quien: Solicitante, compania: string, monto: string, por: Por, anula = '') {
  const id = idNuevo();
  const { empresaId, acceso } = quien;
  await ejecutor.ejecutar(contextoDe(quien), (tx) =>
    tx.execute(sql`
      INSERT INTO pagos_compania (empresa_id, sede_id, id, compania_id, monto, medio, retencion, anula_id, motivo)
      VALUES (${empresaId}, ${acceso.sedeActivaId}, ${id}, ${compania}, ${monto},
        ${'medio' in por ? por.medio : null}, ${'retencion' in por ? por.retencion : null},
        ${anula || null}, ${anula ? 'repetido' : null})`),
  );
  return id;
}
const cobra = (): Solicitante => {
  const { acceso } = hotel.centro;
  const sedes = [{ sedeId: acceso.sedeActivaId, rol: 'dueno' }];
  return { ...hotel.centro, acceso: { ...acceso, sedes } } as unknown as Solicitante;
};
const estado = async (compania: string) => (await cartera.estadoDeCuenta(cobra(), compania, null))!;
const enLista = async (compania: string) =>
  (await cartera.empresas(cobra())).empresas.find((e) => e.companiaId === compania)?.saldo.aTexto();

describe('lo que pagan las empresas', () => {
  it('baja lo que debe; el estado de cuenta mezcla cuentas, pagos y retenciones', async () => {
    const [{ id }, empresa, { quien }] = [await alojada(), await fiada(), await conCaja()];
    await pasar(id, empresa);
    const errado = await anotar(quien, empresa, '100000', { medio: 'nequi' });
    await anotar(quien, empresa, '-100000', { medio: 'nequi' }, errado);
    await anotar(quien, empresa, '10000', { retencion: 'reteica' });
    await anotar(quien, empresa, '200000', { medio: 'transferencia' });
    const e = await estado(empresa);
    expect([e.saldo, e.saldoEnSede, e.enOtrasSedes].map((d) => d.aTexto())).toEqual([
      ...['30000.00', '30000.00', '0.00'],
    ]);
    expect(await enLista(empresa)).toBe('30000.00');
    const deQuien = async (en: Solicitante) =>
      (await cartera.estadoDeCuenta(
        { ...cobra(), cuentaId: en.cuentaId },
        empresa,
        null,
      ))!.renglones
        .map((r) => r.clase === 'pago' && r.enSuCaja)
        .join();
    expect(await deQuien(quien)).toBe('true,false,true,false');
    expect(await deQuien(cobra())).toBe('false,false,false,false');
    expect(e.renglones.map((r) => [r.clase, r.monto.aTexto(), r.deshecho?.motivo])).toEqual([
      ['pago', '200000.00', undefined],
      ['retencion', '10000.00', undefined],
      ['pago', '100000.00', 'repetido'],
      ['cuenta', '240000.00', undefined],
    ]);
  });

  it('se pagina mezclado sin perder ni repetir', async () => {
    const [{ id }, empresa, { quien }] = [await alojada(), await fiada(), await conCaja()];
    await pasar(id, empresa);
    for (let i = 0; i < 54; i += 1)
      await anotar(quien, empresa, '1', i % 2 ? { medio: 'tarjeta' } : { retencion: 'reteica' });
    const primera = await estado(empresa);
    const segunda = await cartera.estadoDeCuenta(cobra(), empresa, primera.siguiente);
    const vistos = [...primera.renglones, ...segunda!.renglones].map((r) => r.id);
    expect([primera.renglones.length, vistos.length, new Set(vistos).size]).toEqual([50, 55, 55]);
    expect(segunda!.siguiente).toBeNull();
  });

  it('el dinero entra al arqueo de quien lo recibe; lo retenido no', async () => {
    const [{ id }, empresa, { quien, turnoId }] = [
      ...[await alojada(), await fiada(), await conCaja(10_000n)],
    ] as const;
    await pasar(id, empresa);
    const efectivo = await anotar(quien, empresa, '50000', { medio: 'efectivo' });
    await anotar(quien, empresa, '7000', { retencion: 'retefuente' });
    expect(dicho(await cerrar(quien, turnoId, conteo({ efectivo: 10_000n })))).toBe(
      'efectivo -50000.00',
    );
    expect(dicho(await cerrar(quien, turnoId, conteo({ efectivo: 60_000n })))).toBe('cerrada');
    // Anulado con la caja ya cerrada: el cierre no cambia y se ve lo que se anuló después.
    await anotar(quien, empresa, '-50000', { medio: 'efectivo' }, efectivo);
    const r = await caja.consultar.turno(quien, turnoId, false);
    if (!r.ok) throw new Error(r.error.codigo);
    const enEfectivo = r.valor.cierre?.renglones.find((x) => x.medio === 'efectivo');
    expect(
      [enEfectivo!.esperado, enEfectivo!.contado, enEfectivo!.anuladoDespues].map((d) =>
        d.aTexto(),
      ),
    ).toEqual(['60000.00', '60000.00', '-50000.00']);
    expect((await estado(empresa)).saldo.aTexto()).toBe('233000.00');
  });

  it('lo que ya pagó no se deshace; pagado todo, se archiva', async () => {
    const [{ id }, empresa, { quien }] = [await alojada(), await fiada(), await conCaja()];
    const trasladoId = idNuevo();
    await pasar(id, empresa, { trasladoId });
    const abono = await anotar(quien, empresa, '1', { medio: 'nequi' });
    expect(await devolver(id, trasladoId)).toBe('folio.traslado_pagado');
    await anotar(quien, empresa, '239999', { medio: 'transferencia' });
    // En cero sigue a la vista: el contador coteja ahí los pagos y los certificados.
    expect(await enLista(empresa)).toBe('0.00');
    expect(codigo(await companias.archivar(hotel.centro, empresa, true))).toBe('ok');
    // Archivada, anular un pago la dejaría debiendo sin que nadie lo vea.
    await expect(anotar(quien, empresa, '-1', { medio: 'nequi' }, abono)).rejects.toMatchObject({
      cause: { constraint: 'companias_archivada_debe' },
    });
  });

  it('dos sedes: cada una solo cubre lo suyo', async () => {
    const [centro, playa] = [await alojada(), await alojada(hotel.playa)];
    const [empresa, { quien }] = [await fiada(), await conCaja()];
    await pasar(centro.id, empresa);
    await pasar(playa.id, empresa, { en: hotel.playa });
    await expect(
      anotar(quien, empresa, '240001', { medio: 'transferencia' }),
    ).rejects.toMatchObject({ cause: { constraint: 'companias_saldo_a_favor' } });
    await anotar(quien, empresa, '240000', { medio: 'transferencia' });
    const e = await estado(empresa);
    expect([e.saldo.aTexto(), e.enOtrasSedes.aTexto()]).toEqual(['0.00', '240000.00']);
  });
});
