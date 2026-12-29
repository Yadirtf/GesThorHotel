import { randomUUID } from 'node:crypto';
import type { Dinero, Resultado } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import type { Solicitante } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { CreditoDeCompaniaPg } from '../../src/modulos/companias/infraestructura/credito-de-compania-pg';
import { AnularPagoCompania } from '../../src/modulos/folios/aplicacion/anular-pago-compania';
import { RegistrarPagoCompania } from '../../src/modulos/folios/aplicacion/registrar-pago-compania';
import type { ErrorFolio } from '../../src/modulos/folios/dominio/errores-folio';
import type { ComoPago } from '../../src/modulos/folios/dominio/lo-que-paga-una-empresa';
import { RepositorioPagosCompaniaPg } from '../../src/modulos/folios/infraestructura/repositorio-pagos-compania-pg';
import { alguien, conCaja, conteo, dicho } from './apoyo-caja';
import { cerrar } from './apoyo-cobros';
import { filas } from './apoyo-huespedes';
import { pesos } from './apoyo-repartos';
import { hotel, otroEjecutor } from './apoyo-reservas';
import { alojada, companias, devolver, fiada, idNuevo, pasar } from './apoyo-traslados';
import { codigo } from './apoyo-habitaciones';

/** Anotar y anular lo que paga una empresa (#101), sobre la base real y desde dos procesos. */
const proceso = () => {
  const ejecutor = otroEjecutor();
  const pagos = new RepositorioPagosCompaniaPg(ejecutor, new CreditoDeCompaniaPg(ejecutor));
  const reloj = { ahora: () => new Date() };
  return {
    registrar: new RegistrarPagoCompania(pagos, reloj),
    anular: new AnularPagoCompania(pagos, reloj, randomUUID),
  };
};
const [uno, dos] = [proceso(), proceso()];
const como = (r: Resultado<Dinero, ErrorFolio>) => (r.ok ? r.valor.aTexto() : r.error.codigo);
const NEQUI: ComoPago = { medio: 'nequi', retencion: null };
const EFECTIVO: ComoPago = { medio: 'efectivo', retencion: null };
const RETEICA: ComoPago = { medio: null, retencion: 'reteica' };
const pagar = async (
  quien: Solicitante,
  companiaId: string,
  monto: bigint,
  {
    por = NEQUI,
    saldo = 240_000n,
    desde = uno,
    pagoId = idNuevo(),
  }: { por?: ComoPago; saldo?: bigint; desde?: typeof uno; pagoId?: string } = {},
) =>
  como(
    await desde.registrar.ejecutar(quien, {
      ...{ pagoId, companiaId, monto: pesos(monto), saldoVisto: pesos(saldo), ...por },
    }),
  );
const quitar = async (
  quien: Solicitante,
  companiaId: string,
  pagoId: string,
  { desde = uno, propios = true } = {},
) => como(await desde.anular.ejecutar(quien, { companiaId, pagoId, motivo: 'repetido' }, propios));
/** Una empresa que debe $ 240.000 y alguien con caja. */
async function debiendo(en = hotel.centro) {
  const [{ id }, empresa, suya] = [await alojada(en), await fiada(), await conCaja(0n, en)];
  const trasladoId = idNuevo();
  expect(await pasar(id, empresa, { trasladoId, en })).toBeTruthy();
  return { id, empresa, trasladoId, ...suya };
}
const eventosDe = (empresa: string) =>
  filas<{ tipo: string; carga: Record<string, unknown> }>(
    `SELECT tipo, carga FROM plataforma.outbox WHERE carga ->> 'companiaId' = $1
        AND tipo ~ '(empresa|retencion)-' ORDER BY registrado_en`,
    [empresa],
  );

describe('anotar y anular lo que paga una empresa', () => {
  it('un pago, una retención y una anulación: lo que queda, la caja y los eventos', async () => {
    const { quien, turnoId, empresa } = await debiendo();
    const pagoId = idNuevo();
    expect(await pagar(quien, empresa, 200_000n, { por: EFECTIVO, pagoId })).toBe('40000.00');
    expect(await pagar(quien, empresa, 200_000n, { por: EFECTIVO, pagoId, desde: dos })).toBe(
      '40000.00',
    );
    const saldo = 40_000n;
    expect(await pagar(quien, empresa, 36_001n, { por: RETEICA, saldo })).toBe(
      'folio.retencion_excesiva',
    );
    expect(await pagar(quien, empresa, 36_000n, { por: RETEICA, saldo })).toBe('4000.00');
    expect(await quitar(quien, empresa, pagoId, { propios: false })).toBe('folio.anular_propio');
    // Otra persona sí, aunque no pueda anular lo suyo.
    expect(await quitar(await alguien(), empresa, pagoId, { propios: false })).toBe('204000.00');
    expect(await quitar(quien, empresa, pagoId, { desde: dos })).toBe('204000.00');
    expect(dicho(await cerrar(quien, turnoId, conteo()))).toBe('cerrada');
    const eventos = await eventosDe(empresa);
    expect(eventos.map((e) => [e.tipo, e.carga.pago, e.carga.saldoEnSede])).toEqual([
      ['folios.pago-de-empresa-registrado', '200000.00', '40000.00'],
      ['folios.retencion-registrada', '36000.00', '4000.00'],
      ['folios.pago-de-empresa-anulado', '200000.00', '204000.00'],
    ]);
  });

  it('dos personas anotan la misma transferencia a la vez: entra una', async () => {
    const { quien, empresa } = await debiendo();
    const { quien: otra } = await conCaja();
    const r = await Promise.all([
      pagar(quien, empresa, 240_000n),
      pagar(otra, empresa, 240_000n, { desde: dos }),
    ]);
    expect(r.sort()).toEqual(['0.00', 'folio.deuda_cambio']);
  });

  it('pagar mientras se deshace el traslado: gana uno y nunca queda a favor', async () => {
    const { quien, empresa, id, trasladoId } = await debiendo();
    const [pago, deshecho] = await Promise.all([
      pagar(quien, empresa, 1_000n),
      devolver(id, trasladoId),
    ]);
    expect([
      ['239000.00', 'folio.traslado_pagado'],
      ['folio.deuda_cambio', '240000.00'],
    ]).toContainEqual([pago, deshecho]);
  });

  it('pagar mientras se cierra la caja: el cierre lo cuenta o el pago no entra', async () => {
    for (let i = 0; i < 4; i += 1) {
      const { quien, empresa, turnoId } = await debiendo();
      const [pago, cierre] = await Promise.all([
        pagar(quien, empresa, 50_000n, { por: EFECTIVO, desde: dos }),
        cerrar(quien, turnoId, conteo()),
      ]);
      if (pago === 'folio.caja_cerrada') expect(dicho(cierre)).toBe('cerrada');
      else expect([pago, dicho(cierre)]).toEqual(['190000.00', 'efectivo -50000.00']);
    }
  });

  it('sin caja, en otra sede, con un id de otra sede o de una archivada: no', async () => {
    const { quien, empresa } = await debiendo();
    const sinCaja = await alguien();
    expect(await pagar(sinCaja, empresa, 1n)).toBe('folio.caja_cerrada');
    const retuvo = idNuevo();
    expect(await pagar(sinCaja, empresa, 1n, { por: RETEICA, pagoId: retuvo })).toBe('239999.00');
    expect(await quitar(sinCaja, empresa, retuvo, { propios: false })).toBe('240000.00');
    const pagoId = idNuevo();
    expect(await pagar(quien, empresa, 240_000n, { pagoId })).toBe('0.00');
    expect(await quitar(hotel.playa, empresa, pagoId)).toBe('folio.pago_no_encontrado');
    const playa = await debiendo(hotel.playa);
    expect(await pagar(playa.quien, playa.empresa, 1n, { pagoId })).toBe('folio.id_en_uso');
    expect(codigo(await companias.archivar(hotel.centro, empresa, true))).toBe('ok');
    expect(await quitar(sinCaja, empresa, pagoId)).toBe('folio.pago_de_archivada');
  });
});
