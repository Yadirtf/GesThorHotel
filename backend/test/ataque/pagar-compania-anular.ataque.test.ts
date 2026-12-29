import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { administradoras } from './apoyo-anular';
import { archivar, reactivar } from './apoyo-companias';
import { cerrada, cerrar, conCaja, conteo } from './apoyo-caja';
import { turnos } from './apoyo-folios';
import { consultar } from './apoyo-habitaciones';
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
  sinCobrar,
  sinFuga,
} from './apoyo-pagar-compania';
import { deudora, fiarle, pagosDe } from './apoyo-pagos-compania';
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

/** Quién anula qué, con qué motivo, y el tope de lo retenido (#101, ADR-0034 puntos 5, 7 y 8). */
const playa = inject('entorno').hotelA.sedeSinRol;
let jefas: Empleado[];
let cajera: Empleado;
/** Con caja, y ninguna de las que anulan. */
let cobra: Llamar;
let ana: Awaited<ReturnType<typeof conRoles>>;
let dueno: Llamar;
let h: Awaited<ReturnType<typeof hotelListo>>;
let aqui: string;
const jefa = turnos(() => jefas);
const con = (motivo: unknown, mas = {}) => ({ motivo, ...mas });

usarIpsDesde(38912);
beforeAll(async () => {
  await limpiarTraslados();
  dueno = await como('dueno');
  ana = await conRoles('recepcion', 'recepcion');
  jefas = await administradoras(9);
  cobra = jefas.pop()!.llamar;
  h = await hotelListo(dueno, 4);
  aqui = await h.reservada(ana.llamar);
  await cajasAbiertas(aqui);
  [cajera] = (await administradoras(1)) as [Empleado];
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
});

describe('lo de la propia caja', () => {
  it('quien administra no anula lo que recibió, ni con la caja ya cerrada; otra persona sí', async () => {
    const empresa = await deudora(aqui, '100000');
    await sinCobrar(async () =>
      niega(await pagarle(cajera.llamar, empresa), 409, 'folio.caja_cerrada'),
    );
    const caja = await conCaja(cajera.llamar);
    const id = await pagado(cajera.llamar, empresa);
    const suyo = () =>
      sinCobrar(async () => {
        for (const motivo of ['repetido', 'no-recibido', 'medio-equivocado'])
          niega(
            await anularle(cajera.llamar, empresa, id, con(motivo)),
            403,
            'folio.anular_propio',
          );
      });
    await suyo();
    const cierre = await cerrar(cajera.llamar, caja, conteo({ efectivo: '51000.00' }));
    expect(cerrada(cierre)).toBe(true);
    await suyo();
    queda(await anularle(jefas[0]!.llamar, empresa, id), 100_000);
    // Lo suyo ya anulado por otra: repetirlo no hace nada más.
    queda(await anularle(cajera.llamar, empresa, id), 100_000);
    expect(await rastro(empresa)).toEqual([2, 2]);
  });

  it('el dueño sí anula lo suyo, y el renglón queda en la misma caja', async () => {
    const empresa = await deudora(aqui, '100000');
    const id = await pagado(dueno, empresa);
    queda(await anularle(dueno, empresa, id), 100_000);
    const [uno, dos] = await pagosDe(empresa);
    expect(uno!.turno_id).toBeTruthy();
    expect(dos!.turno_id).toBe(uno!.turno_id);
  });
});

describe('el motivo', () => {
  it('de otra clase, inventado, con campos de más o sin él: 400', async () => {
    const empresa = await deudora(aqui, '100000');
    const dinero = await pagado(cobra, empresa);
    const impuesto = await pagado(cobra, empresa, retuvo({ saldoVisto: '99000.00' }));
    await sinCobrar(async () => {
      const [cruzado, alReves] = [con('impuesto-equivocado'), con('medio-equivocado')];
      niega(await anularle(jefa(), empresa, dinero, cruzado), 400, 'folio.motivo_invalido');
      niega(await anularle(jefa(), empresa, impuesto, alReves), 400, 'folio.motivo_invalido');
      for (const cuerpo of [
        ...[null, {}, [], con(null), con(''), con('Repetido'), con(['repetido']), con('x')],
        ...[con('repetido', { monto: '1.00' }), con('repetido', { turnoId: randomUUID() })],
        ...[con('repetido', { registradoPor: randomUUID() }), con('cambio-la-cuenta')],
      ])
        sinFuga(await anularle(jefa(), empresa, dinero, cuerpo), 400, JSON.stringify(cuerpo));
    });
    queda(await anularle(jefa(), empresa, impuesto, con('impuesto-equivocado')), 99_000);
    queda(await anularle(jefa(), empresa, dinero, con('medio-equivocado')), 100_000);
    niega(await anularle(jefa(), empresa, dinero), 409, 'folio.ya_anulado');
  });

  it('de una archivada: ni pago ni retención, hasta reactivarla', async () => {
    const empresa = await deudora(aqui, '1000');
    const id = await pagado(cobra, empresa, pago({ saldoVisto: '1000.00' }));
    sinFuga(await jefa()('POST', archivar(empresa)), 204, 'archivar');
    await sinCobrar(async () => {
      niega(await anularle(jefa(), empresa, id), 409, 'folio.pago_de_archivada');
      niega(await pagarle(jefa(), empresa), 409, 'folio.deuda_cambio');
    });
    sinFuga(await jefa()('POST', reactivar(empresa)), 204, 'reactivar');
    queda(await anularle(jefa(), empresa, id), 1000);
  });
});

describe('el 15 % de lo retenido', () => {
  const uno = (cuanto: number, debe: number, retencion = 'reteica') =>
    retuvo({ monto: `${cuanto}.00`, saldoVisto: `${debe}.00`, retencion });

  it('exacto sí, un peso más no, ni repartido entre las tres ni pagando antes', async () => {
    const empresa = await deudora(aqui, '100001');
    // El 15 % es 15.000,15: el peso que sobra no cabe.
    niega(await pagarle(jefa(), empresa, uno(15_001, 100_001)), 409, 'folio.retencion_excesiva');
    queda(await pagarle(jefa(), empresa, uno(5000, 100_001, 'retefuente')), 95_001);
    await pagado(jefa(), empresa, pago({ monto: '80000.00', saldoVisto: '95001.00' }));
    queda(await pagarle(jefa(), empresa, uno(5000, 15_001, 'reteiva')), 10_001);
    niega(await pagarle(jefa(), empresa, uno(5001, 10_001)), 409, 'folio.retencion_excesiva');
    queda(await pagarle(jefa(), empresa, uno(5000, 10_001)), 5001);
    niega(await pagarle(jefa(), empresa, uno(1, 5001)), 409, 'folio.retencion_excesiva');
  });

  it('varias a la vez, cada una adivinando el saldo que dejará la anterior: no pasan de tres', async () => {
    for (let vuelta = 0; vuelta < 3; vuelta += 1) {
      const empresa = await deudora(aqui, '100000');
      const rs = await Promise.all(
        Array.from({ length: 12 }, (_, i) =>
          pagarle(jefa(), empresa, uno(5000, 100_000 - 5000 * (i % 4))),
        ),
      );
      expect(codigos(rs).filter((c) => c === 'ok').length).toBeLessThanOrEqual(3);
      const total = (await pagosDe(empresa)).reduce((n, p) => n + Number(p.monto), 0);
      expect(total).toBeLessThanOrEqual(15_000);
    }
  });

  it('anular una devuelve solo su cupo, y lo pasado en la otra sede no lo sube', async () => {
    const empresa = await deudora(aqui, '100000');
    const enPlaya = await como('dueno', 'hotelA', playa);
    await fiarle(empresa, await (await hotelListo(enPlaya, 1)).reservada(ana.enOtra), '900000');
    const id = await pagado(jefa(), empresa, uno(15_000, 100_000));
    niega(await pagarle(jefa(), empresa, uno(1, 85_000)), 409, 'folio.retencion_excesiva');
    for (let i = 0; i < 2; i += 1)
      queda(await anularle(jefa(), empresa, id), 100_000, 'anular dos veces no da dos cupos');
    niega(await pagarle(jefa(), empresa, uno(15_001, 100_000)), 409, 'folio.retencion_excesiva');
    queda(await pagarle(jefa(), empresa, uno(15_000, 100_000)), 85_000);
  });

  it('retener sobre dos cuentas y deshacer una no deja más del 15 % de lo que sigue pasado', async () => {
    const empresa = await fiada();
    const pases: { id: string; trasladoId: string }[] = [];
    for (let i = 0; i < 2; i += 1) {
      const { id } = await h.conLlegada(ana.llamar, { companiaId: empresa });
      pases.push({ id, trasladoId: (await pasada(ana.llamar, id, empresa)).trasladoId });
    }
    queda(await pagarle(jefa(), empresa, uno(72_000, 480_000)), 408_000);
    await deshacerPase(jefa(), pases[0]!.id, pases[0]!.trasladoId);
    // Hoy se deshace: quedan 72.000 retenidos de 240.000, el 30 %.
    const [r] = await consultar<{ cabe: boolean; parte: string }>(
      `SELECT sum(p.monto) * 100 <= t.pasado * 15 AS cabe, sum(p.monto) || ' de ' || t.pasado AS parte
         FROM pagos_compania p, (SELECT sum(monto) AS pasado FROM traslados_folio WHERE compania_id = $1) t
        WHERE compania_id = $1 AND retencion IS NOT NULL GROUP BY t.pasado`,
      [empresa],
    );
    expect(r, r!.parte).toMatchObject({ cabe: true });
  });
});
