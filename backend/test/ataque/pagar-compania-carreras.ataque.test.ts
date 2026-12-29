import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { administradoras } from './apoyo-anular';
import { cerrada, cerrar, conCaja, conteo } from './apoyo-caja';
import { archivar } from './apoyo-companias';
import { turnos } from './apoyo-folios';
import { consultar, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import {
  anularle,
  cajasAbiertas,
  codigos,
  niega,
  pagado,
  pagarle,
  pago,
  queda,
  rastro,
  retuvo,
} from './apoyo-pagar-compania';
import { deudaEn, deudora, fiarle, pagosDe } from './apoyo-pagos-compania';
import { despedir, type Empleado } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import {
  conRoles,
  deshacerPase,
  fiada,
  hotelListo,
  limpiarTraslados,
  pasada,
} from './apoyo-traslados';
import { usarIpsDesde } from './cliente';

/** Pagar y anular por la API mientras otro paga, cierra la caja, deshace o archiva (#101). */
const { sedeId: centro, sedeSinRol: playa } = inject('entorno').hotelA;
const marca = registroDesde().length;
let jefas: Empleado[];
let cajeras: Empleado[];
let ana: Awaited<ReturnType<typeof conRoles>>;
let cobra: Llamar;
let enPlaya: Llamar;
let h: Awaited<ReturnType<typeof hotelListo>>;
let aqui: string;
let alla: string;
const jefa = turnos(() => jefas);
const veces = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
/** Las dos a la vez, con unos milisegundos de ventaja para una u otra. */
const cruzadas = <A, B>(i: number, a: () => Promise<A>, b: () => Promise<B>) =>
  Promise.all([esperar(i % 2 ? i * 2 : 0).then(a), esperar(i % 2 ? 0 : i * 2).then(b)]);

usarIpsDesde(38656);
beforeAll(async () => {
  await limpiarTraslados();
  const dueno = await como('dueno');
  ana = await conRoles('recepcion', 'recepcion');
  jefas = await administradoras(9);
  const doble = await conRoles('administrador', 'administrador');
  [cobra, enPlaya] = [doble.llamar, doble.enOtra];
  h = await hotelListo(dueno, 9);
  aqui = await h.reservada(ana.llamar);
  alla = await (await hotelListo(await como('dueno', 'hotelA', playa), 1)).reservada(ana.enOtra);
  await cajasAbiertas(aqui);
  // Estas abren y cierran la suya.
  cajeras = await administradoras(2);
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
});

describe('dos personas', () => {
  it('doce veces el mismo envío: todas 200, un renglón y un evento', async () => {
    const empresa = await deudora(aqui, '100000');
    const p = pago({ monto: '100000.00' });
    const rs = await Promise.all(veces(12, () => pagarle(jefa(), empresa, p)));
    for (const r of rs) queda(r, 0);
    expect(await rastro(empresa)).toEqual([1, 1]);
  });

  it('doce anotan la misma transferencia con ids distintos: entra una', async () => {
    const empresa = await deudora(aqui, '100000');
    const rs = await Promise.all(veces(12, () => pagarle(jefa(), empresa)));
    expect(codigos(rs)).toEqual([...Array<string>(11).fill('folio.deuda_cambio'), 'ok']);
    expect([await deudaEn(empresa, centro), await rastro(empresa)]).toEqual([99_000, [1, 1]]);
  });

  it('un mismo id para dos empresas, o en dos sedes: solo una lo usa', async () => {
    for (let i = 0; i < 4; i += 1) {
      const [una, otra] = [await deudora(aqui, '100000'), await deudora(aqui, '100000')];
      await fiarle(otra, alla, '100000');
      const p = retuvo();
      const rs = await cruzadas(
        i,
        () => pagarle(jefa(), una, p),
        () => pagarle(i < 2 ? jefa() : enPlaya, otra, p),
      );
      expect(codigos(rs)).toEqual(['folio.id_en_uso', 'ok']);
      expect((await rastro(una))[0] + (await rastro(otra))[0]).toBe(1);
    }
  });

  it('diez anulan el mismo, con dos motivos: un solo inverso y cada quien sabe si fue el suyo', async () => {
    const empresa = await deudora(aqui, '100000');
    const id = await pagado(cobra, empresa);
    const rs = await Promise.all(
      veces(10, (i) =>
        anularle(jefa(), empresa, id, { motivo: i % 2 ? 'repetido' : 'no-recibido' }),
      ),
    );
    expect(codigos(rs)).toEqual([
      ...[...Array<string>(5).fill('folio.ya_anulado'), ...Array<string>(5).fill('ok')],
    ]);
    expect([await deudaEn(empresa, centro), await rastro(empresa)]).toEqual([100_000, [2, 2]]);
  });
});

it('contra el cierre de caja: o entra al arqueo, o no entra', async () => {
  const empresa = await deudora(aqui, '100000');
  let debe = 100_000;
  for (let i = 0; i < 8; i += 1) {
    const { llamar } = cajeras[i % 2]!;
    const caja = await conCaja(llamar);
    const p = pago({ saldoVisto: `${debe}.00` });
    const [r, c] = await cruzadas(
      i,
      () => pagarle(llamar, empresa, p),
      () => cerrar(llamar, caja),
    );
    expect(c.estado).toBe(200);
    if (cerrada(c)) niega(r, 409, 'folio.caja_cerrada');
    else {
      queda(r, (debe -= 1000));
      expect(c.json?.diferencias).toEqual([{ medio: 'efectivo', valor: '-1000.00' }]);
      expect((await pagosDe(empresa)).find((x) => x.id === p.pagoId)?.turno_id).toBe(caja);
      expect(cerrada(await cerrar(llamar, caja, conteo({ efectivo: '51000.00' })))).toBe(true);
    }
  }
  expect(await deudaEn(empresa, centro)).toBe(debe);
});

it('contra deshacer el traslado: gana uno y nunca queda a favor', async () => {
  for (let i = 0; i < 8; i += 1) {
    const empresa = await fiada();
    const { id } = await h.conLlegada(ana.llamar, { companiaId: empresa });
    const { trasladoId } = await pasada(ana.llamar, id, empresa);
    const [r, d] = await cruzadas(
      i,
      () => pagarle(jefa(), empresa, pago({ saldoVisto: '240000.00' })),
      () => deshacerPase(jefa(), id, trasladoId),
    );
    if (r.estado === 200) niega(d, 409, 'folio.traslado_pagado');
    else {
      niega(r, 409, 'folio.deuda_cambio');
      expect(d.estado, d.texto).toBe(200);
    }
    expect(await deudaEn(empresa, centro)).toBe(r.estado === 200 ? 239_000 : 0);
  }
});

it('contra archivar: nunca queda archivada debiendo', async () => {
  for (let i = 0; i < 8; i += 1) {
    const empresa = await deudora(aqui, '1000');
    const p = pago({ saldoVisto: '1000.00' });
    const paga = i < 4;
    if (!paga) await pagado(cobra, empresa, p);
    const [r, a] = await cruzadas(
      i,
      () => (paga ? pagarle(jefa(), empresa, p) : anularle(jefa(), empresa, p.pagoId)),
      () => jefa()('POST', archivar(empresa)),
    );
    if (paga) queda(r, 0);
    else if (a.estado === 204) niega(r, 409, 'folio.pago_de_archivada');
    else queda(r, 1000);
    if (a.estado !== 204) expect(a.json?.codigo).toBe('compania.con_saldo');
    const [c] = await consultar<{ a: boolean }>(
      'SELECT archivada AS a FROM companias WHERE id = $1',
      [empresa],
    );
    expect(c!.a && (await deudaEn(empresa, centro)) > 0).toBe(false);
  }
});

it('ni un bloqueo cruzado ni un 500 en el registro', () => {
  expect(registroDesde(marca)).not.toMatch(/deadlock|40P01|55P03|"level":(50|60)|"estado":500/);
});
