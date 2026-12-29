import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { administradoras } from './apoyo-anular';
import { turnos } from './apoyo-folios';
import { registroDesde } from './apoyo-habitaciones';
import {
  anularle,
  cajasAbiertas,
  niega,
  pagado,
  pagarle,
  pago,
  queda,
  rastro,
  retuvo,
  rutaPagos,
  sinCobrar,
  sinFuga,
} from './apoyo-pagar-compania';
import { deudaEn, deudora, pagosDe } from './apoyo-pagos-compania';
import { despedir, type Empleado } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { hotelListo, limpiarTraslados } from './apoyo-traslados';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Cuerpos torcidos, valores extremos e ids reutilizados al pagar o anular (#101): nunca un 500 ni un peso de más. */
const { sedeId: centro } = inject('entorno').hotelA;
const marca = registroDesde().length;
let jefas: Empleado[];
let aqui: string;
let empresa: string;
const jefa = turnos(() => jefas);

usarIpsDesde(38144);
beforeAll(async () => {
  await limpiarTraslados();
  jefas = await administradoras(10);
  aqui = await (await hotelListo(await como('dueno'), 1)).reservada(jefa());
  await cajasAbiertas(aqui);
  empresa = await deudora(aqui, '100000');
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
});

const muestra = (v: unknown) => JSON.stringify(v)?.slice(0, 100) ?? 'undefined';

describe('el dinero', () => {
  it('negativo, decimal, exponente, flotante, con otros dígitos o de otro tipo: 400', () =>
    sinCobrar(async () => {
      const malos = [
        ...['-1000.00', '-0.00', '0.00', '0', '1000', '1000.0', '1000.001', '1000.50', '01000.00'],
        ...['NaN', 'Infinity', '1e3', '1e3.00', '1.00e3', '0x3E8.00', '١٠٠٠.٠٠', '１０００.00'],
        ...[' 1000.00', '1000.00\n', '1000.00\u0000', '1,000.00', '+1000.00', '1\u200b000.00', ''],
        ...['1000000000000.00', '9'.repeat(400), 1000, 1e3, 0.1, -1, null, true, ['1000.00']],
        ...[{ $gt: '' }, { centavos: '100000' }, undefined],
      ];
      for (const [i, malo] of malos.entries()) {
        const cambio = i % 3 ? { monto: malo } : { saldoVisto: malo };
        const cuerpo = i % 2 ? pago(cambio) : retuvo(cambio);
        sinFuga(await pagarle(jefa(), empresa, cuerpo), 400, muestra(cambio));
      }
    }));

  it('el más grande que cabe, un peso de más o un saldo inventado: 409 sin decir cuánto debe', () =>
    sinCobrar(async () => {
      const tope = '999999999999.00';
      for (const cuerpo of [pago({ monto: tope }), pago({ monto: '100001.00' })])
        niega(await pagarle(jefa(), empresa, cuerpo), 409, 'folio.pago_mayor_a_la_deuda');
      for (const saldoVisto of [tope, '1.00', '99999.00', '100001.00'])
        niega(await pagarle(jefa(), empresa, pago({ saldoVisto })), 409, 'folio.deuda_cambio');
    }));

  it('una deuda enorme se paga entera, hasta el último peso', async () => {
    const grande = await deudora(aqui, '999999999999');
    const [monto, saldoVisto] = ['999999999998.00', '999999999999.00'];
    queda(await pagarle(jefa(), grande, pago({ monto, saldoVisto })), 1);
    queda(await pagarle(jefa(), grande, pago({ monto: '1.00', saldoVisto: '1.00' })), 0);
    const otro = pago({ monto: '1.00', saldoVisto: '1.00' });
    niega(await pagarle(jefa(), grande, otro), 409, 'folio.deuda_cambio');
    expect(await deudaEn(grande, centro)).toBe(0);
  });
});

describe('lo demás del cuerpo', () => {
  it('campos de más, de menos, mezclados o de otro tipo: 400', () =>
    sinCobrar(async () => {
      for (const cambios of [
        ...[{ turnoId: randomUUID() }, { registradoPor: randomUUID() }, { sedeId: randomUUID() }],
        ...[{ empresaId: 'x' }, { companiaId: empresa }, { anulaId: randomUUID() }, { rol: 'x' }],
        ...[{ motivo: 'repetido' }, { registradoEn: '2020-01-01' }, { constructor: 1 }],
        ...[{ retencion: 'reteica' }, { retencion: null }, { clase: 'retencion' }],
        ...['PAGO', 'págo', '', null, 1, ['pago'], undefined].map((clase) => ({ clase })),
        ...['cheque', 'Efectivo', 'efectivo ', null, ['efectivo'], undefined].map((medio) => ({
          medio,
        })),
        ...['x', '', null, {}, [randomUUID()], `${randomUUID()}' --`, undefined].map((pagoId) => ({
          pagoId,
        })),
      ])
        sinFuga(await pagarle(jefa(), empresa, pago(cambios)), 400, muestra(cambios));
      for (const cambios of [{ medio: 'nequi' }, { medio: null }, { retencion: 'iva' }])
        sinFuga(await pagarle(jefa(), empresa, retuvo(cambios)), 400, muestra(cambios));
    }));

  it('JSON roto, ajeno, enorme o con __proto__: 4xx y nada queda', () =>
    sinCobrar(async () => {
      const abierto = JSON.stringify(pago()).slice(0, -1);
      for (const [crudo, estados] of [
        ...['{', '', 'null', '[]', '"x"', '[[[['].map((c) => [c, [400]] as const),
        [`${abierto},"__proto__":{"turnoId":"x"}}`, [400]] as const,
        [`${abierto},"monto":"5.00","monto":"-5.00"}`, [400]] as const,
        [`{"a":"${'x'.repeat(300_000)}"}`, [400, 413]] as const,
        ['{"a":'.repeat(20_000), [400, 413]] as const,
      ])
        for (const ruta of [
          rutaPagos(empresa),
          `${rutaPagos(empresa)}/${randomUUID()}/anulacion`,
        ]) {
          const { token } = jefas[crudo.length % jefas.length]!;
          const r = await pedir('POST', ruta, {
            ...{ crudo, desde: ipNueva() },
            cabeceras: { Authorization: `Bearer ${token}`, 'X-Gesthor-Sede': centro },
          });
          expect(estados, `${crudo.slice(0, 40)} ${r.texto}`).toContain(r.estado);
          sinFuga(r, r.estado, crudo.slice(0, 40));
        }
    }));

  it('la empresa o el pago rotos en la ruta: 404', () =>
    sinCobrar(async () => {
      for (const mala of ['x', `${empresa}x`, "' OR 1=1", '%00', '..', '__proto__', '😀']) {
        const parte = mala === '%00' ? mala : encodeURIComponent(mala);
        for (const r of [
          await pagarle(jefa(), parte),
          await anularle(jefa(), parte, randomUUID()),
          await anularle(jefa(), empresa, parte),
        ]) {
          expect([400, 404], `${mala} ${r.texto}`).toContain(r.estado);
          sinFuga(r, r.estado, mala);
        }
      }
    }));
});

describe('el identificador', () => {
  it('igual, en mayúsculas o con otro saldo visto: 200 y uno solo; con algo distinto, 409', async () => {
    const suya = await deudora(aqui, '100000');
    const p = pago({ medio: 'nequi' });
    await pagado(jefa(), suya, p);
    const ajena = await deudora(aqui, '100000');
    await sinCobrar(async () => {
      for (const igual of [{}, { pagoId: p.pagoId.toUpperCase() }, { saldoVisto: '5.00' }])
        queda(await pagarle(jefa(), suya.toUpperCase(), { ...p, ...igual }), 99_000);
      for (const cambio of [{ monto: '1001.00' }, { medio: 'efectivo' }])
        niega(await pagarle(jefa(), suya, { ...p, ...cambio }), 409, 'folio.id_en_uso');
      const retenida = retuvo({ pagoId: p.pagoId });
      niega(await pagarle(jefa(), suya, retenida), 409, 'folio.id_en_uso');
      niega(await pagarle(jefa(), ajena, p), 409, 'folio.id_en_uso');
      niega(await anularle(jefa(), ajena, p.pagoId), 404, 'folio.pago_no_encontrado');
    });
    expect(await rastro(suya)).toEqual([1, 1]);
  });

  it('reenviar un pago ya anulado no dice que quedó, y el id del inverso no sirve para nada', async () => {
    const suya = await deudora(aqui, '100000');
    const p = retuvo();
    await pagado(jefa(), suya, p);
    queda(await anularle(jefa(), suya, p.pagoId), 100_000);
    const inverso = (await pagosDe(suya)).find((x) => x.anula_id)!.id;
    await sinCobrar(async () => {
      niega(await pagarle(jefa(), suya, p), 409, 'folio.ya_anulado');
      niega(await pagarle(jefa(), suya, { ...p, pagoId: inverso }), 409, 'folio.id_en_uso');
      niega(await anularle(jefa(), suya, inverso), 409, 'folio.es_anulacion');
    });
  });
});

it('nada de esto dejó un 500 ni SQL en el registro', () => {
  expect(registroDesde(marca)).not.toMatch(/Failed query|pagos_compania_|"estado":500/);
});
