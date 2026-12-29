import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { resultadoSql } from './apoyo-disponibilidad';
import { cajasAbiertas } from './apoyo-folios';
import {
  ANOTAR,
  deudora,
  inversoDe,
  pagoDe,
  pagosDe,
  retenido,
  sinPagar,
} from './apoyo-pagos-compania';
import { despedir } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { limpiarTraslados, conRoles, hotelListo } from './apoyo-traslados';
import { usarIpsDesde } from './cliente';

/** Qué renglones acepta la base, y de quién y de cuál caja dice que son (#101, 0056). */
const { empresaId, sedeId: centro, sedeSinRol: playa } = inject('entorno').hotelA;
const FUERA = '23514';
const REPETIDA = '23505';
let ana: Awaited<ReturnType<typeof conRoles>>;
let bea: Awaited<ReturnType<typeof conRoles>>;
let deudaA: string;
let otra: string;
const vivo = randomUUID();
const de = (usuario: string, activa = centro, sedes = [activa]) => ({
  ...{ empresaId, activa, sedes, usuario },
});

usarIpsDesde(37632);
beforeAll(async () => {
  await limpiarTraslados();
  ana = await conRoles('recepcion', 'recepcion');
  bea = await conRoles('recepcion');
  const reserva = await (await hotelListo(await como('dueno'), 1)).reservada(ana.llamar);
  await cajasAbiertas(reserva);
  deudaA = await deudora(reserva, '100000');
  otra = await deudora(reserva, '100000');
  expect(await resultadoSql(de(ana.cuentaId), ANOTAR, pagoDe(deudaA, { id: vivo }))).toBe(1);
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
});

describe('lo que se guarda', () => {
  it('la caja y el autor son de quien lo anota, y anularlo desde otra persona deja la del original', async () => {
    const [dos, id] = [de(ana.cuentaId, centro, [centro, playa]), randomUUID()];
    expect(
      await resultadoSql(dos, ANOTAR, pagoDe(deudaA, { id, monto: '7', medio: 'nequi' })),
    ).toBe(1);
    const mentira = inversoDe(id, '7', { medio: null, retencion: 'reteica' });
    expect(await resultadoSql(de(bea.cuentaId), ANOTAR, pagoDe(deudaA, mentira))).toBe(1);
    const filas = (await pagosDe(deudaA)).filter((p) => p.id === id || p.anula_id === id);
    expect(filas.map((p) => [p.registrado_por, p.medio, p.retencion])).toEqual([
      ...[
        [ana.cuentaId, 'nequi', null],
        [bea.cuentaId, 'nequi', null],
      ],
    ]);
    expect(filas[0]!.turno_id).toBe(filas[1]!.turno_id);
    expect(await resultadoSql(de(bea.cuentaId), ANOTAR, pagoDe(deudaA, mentira))).toBe(REPETIDA);
  });

  it('montos, medios y anulaciones imposibles: no entran', async () => {
    const inverso = inversoDe(vivo, '1000');
    const cambios = await sinPagar(async () => {
      for (const con of [
        ...['0', '-1', '0.5', '999.99', 'NaN', '1000000000001', 'Infinity', '1e30'].map(
          (monto) => ({
            monto,
          }),
        ),
        ...['cheque', 'EFECTIVO', '', 'efectivo '].map((medio) => ({ medio })),
        ...[{ medio: null }, { retencion: 'reteica' }, retenido({ retencion: 'iva' })],
        ...[{ motivo: 'repetido' }, { ...inverso, motivo: null }, { ...inverso, motivo: 'x' }],
        ...['-999', '-1001', '1000', '0', 'NaN'].map((monto) => ({ ...inverso, monto })),
        ...[
          { ...inverso, anula: randomUUID() },
          { ...inverso, anula: null },
        ],
        { ...inverso, companiaId: otra },
      ])
        expect([FUERA, '22003'], JSON.stringify(con)).toContain(
          await resultadoSql(de(ana.cuentaId), ANOTAR, pagoDe(deudaA, con)),
        );
    });
    expect(cambios).toBe(0);
  });

  it('anular una anulación, o a sí mismo: no se puede', async () => {
    const [id, inverso] = [randomUUID(), randomUUID()];
    const ctx = de(ana.cuentaId);
    await resultadoSql(ctx, ANOTAR, pagoDe(deudaA, retenido({ id, monto: '9' })));
    expect(
      await resultadoSql(ctx, ANOTAR, pagoDe(deudaA, inversoDe(id, '9', { id: inverso }))),
    ).toBe(1);
    const suyo = randomUUID();
    for (const con of [
      { anula: inverso, monto: '9', motivo: 'repetido' },
      inversoDe(suyo, '9', { id: suyo }),
    ])
      expect(await resultadoSql(ctx, ANOTAR, pagoDe(deudaA, con))).toBe(FUERA);
    // Una retención no se anula por «medio equivocado».
    await resultadoSql(ctx, ANOTAR, pagoDe(deudaA, retenido({ id: suyo, monto: '9' })));
    const sinMedio = inversoDe(suyo, '9', { motivo: 'medio-equivocado', medio: 'nequi' });
    expect(await resultadoSql(ctx, ANOTAR, pagoDe(deudaA, sinMedio))).toBe(FUERA);
  });
});
