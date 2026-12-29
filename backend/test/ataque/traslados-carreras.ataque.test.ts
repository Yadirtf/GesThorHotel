import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { administradoras } from './apoyo-anular';
import { archivar, rutaDe } from './apoyo-companias';
import { turnos } from './apoyo-folios';
import { consultar, estados, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { despedir, type Empleado, recepcionistas, reservar, pedido } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import {
  debe,
  deshacerPase,
  fiada,
  hotelListo,
  type HotelListo,
  limpiarTraslados,
  niega,
  pasada,
  pasar,
  sinFuga,
  sinSobras,
  traslado,
} from './apoyo-traslados';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Pasar cuentas a la vez (#101): ni dos veces, ni por encima del tope, ni a una empresa archivada. */
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
let personal: Empleado[];
let deAlla: Empleado[];
let jefas: Empleado[];
let dueno: Llamar;
let aqui: HotelListo;
let alla: HotelListo;
const alguien = turnos(() => personal);
const enPlaya = turnos(() => deAlla);
const jefa = turnos(() => jefas);

usarIpsDesde(34560);
beforeAll(async () => {
  await limpiarTraslados();
  dueno = await como('dueno');
  aqui = await hotelListo(dueno, 45);
  alla = await hotelListo(await como('dueno', 'hotelA', hotelA.sedeSinRol), 12);
  personal = await recepcionistas(14);
  deAlla = await recepcionistas(4, 'hotelA', hotelA.sedeSinRol);
  jefas = await administradoras(4);
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
});

const codigos = (rs: readonly Respuesta[]) =>
  rs.map((r) => (r.estado === 200 ? 'ok' : (r.json?.codigo as string))).sort();
const veces = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));

describe('la misma cuenta', () => {
  it('doce veces el mismo pedido: todos 200, un renglón y un evento; con ids distintos gana uno', async () => {
    const empresa = await fiada();
    const { id } = await aqui.conLlegada(alguien(), { companiaId: empresa });
    const p = traslado(empresa);
    const iguales = await Promise.all(veces(12, () => pasar(alguien(), id, p)));
    expect(estados(iguales)).toEqual({ 200: 12 });
    expect(await debe(empresa)).toEqual([240_000, 1, 1]);
    const otra = (await aqui.conLlegada(alguien(), { companiaId: empresa })).id;
    const rs = await Promise.all(veces(12, () => pasar(alguien(), otra, traslado(empresa))));
    expect(codigos(rs)).toEqual([...Array<string>(11).fill('folio.nada_por_pasar'), 'ok']);
    expect(await debe(empresa)).toEqual([480_000, 2, 2]);
  });

  it('deshacerlo diez veces, con motivos distintos: un solo inverso', async () => {
    const empresa = await fiada();
    for (let vuelta = 0; vuelta < 3; vuelta += 1) {
      const { id } = await aqui.conLlegada(alguien(), { companiaId: empresa });
      const { trasladoId } = await pasada(alguien(), id, empresa);
      const motivos = ['empresa-equivocada', 'cambio-la-cuenta'];
      const rs = await Promise.all(
        veces(10, (i) => deshacerPase(jefa(), id, trasladoId, { motivo: motivos[i % 2] })),
      );
      expect(codigos(rs)).toEqual([
        ...[...Array<string>(5).fill('folio.ya_anulado'), ...Array<string>(5).fill('ok')],
      ]);
      expect(await debe(empresa)).toEqual([0, 2 * (vuelta + 1), 2 * (vuelta + 1)]);
    }
  });

  it('un mismo id en dos reservas, o en dos sedes a la vez: solo una lo usa', async () => {
    const empresa = await fiada();
    for (let i = 0; i < 4; i += 1) {
      const [a, b] = await Promise.all([
        aqui.conLlegada(alguien(), { companiaId: empresa }),
        i < 2
          ? aqui.conLlegada(alguien(), { companiaId: empresa })
          : alla.conLlegada(enPlaya(), { companiaId: empresa }),
      ]);
      const p = traslado(empresa);
      const rs = await Promise.all([
        pasar(alguien(), a.id, p),
        pasar(i < 2 ? alguien() : enPlaya(), b.id, p),
      ]);
      expect(codigos(rs)).toEqual(['folio.id_en_uso', 'ok']);
      niega(
        rs.find((r) => r.estado !== 200)!,
        ...([409, 'folio.id_en_uso' as string] as const),
      );
    }
    expect(await debe(empresa)).toEqual([960_000, 4, 4]);
  });
});

describe('el tope', () => {
  it('dos sedes a la vez, y seis cuentas por dos lugares: nunca lo pasan', async () => {
    for (let i = 0; i < 4; i += 1) {
      const empresa = await fiada('479999');
      const [a, b] = await Promise.all([
        aqui.conLlegada(alguien(), { companiaId: empresa }),
        alla.conLlegada(enPlaya(), { companiaId: empresa }),
      ]);
      const rs = await Promise.all([
        esperar(i % 3).then(() => pasar(alguien(), a.id, traslado(empresa))),
        esperar(i % 2).then(() => pasar(enPlaya(), b.id, traslado(empresa))),
      ]);
      expect(codigos(rs)).toEqual(['folio.cupo_excedido', 'ok']);
      expect((await debe(empresa))[0]).toBe(240_000);
    }
    const justa = await fiada('480000');
    const seis = await Promise.all([
      ...veces(4, () => aqui.conLlegada(alguien(), { companiaId: justa })),
      ...veces(2, () => alla.conLlegada(enPlaya(), { companiaId: justa })),
    ]);
    const rs = await Promise.all(
      seis.map(({ id }, i) => pasar(i < 4 ? alguien() : enPlaya(), id, traslado(justa))),
    );
    expect(codigos(rs)).toEqual([...Array<string>(4).fill('folio.cupo_excedido'), 'ok', 'ok']);
    for (const r of rs.filter((x) => x.estado !== 200)) niega(r, 409, 'folio.cupo_excedido');
    expect((await debe(justa))[0]).toBe(480_000);
  });

  it('mientras el dueño le quita el crédito o la archivan: pasa antes o no pasa', async () => {
    for (let i = 0; i < 10; i += 1) {
      const empresa = await fiada();
      const { id } = await aqui.conLlegada(alguien(), { companiaId: empresa });
      const quita = i % 2 === 1;
      const [paso, otro] = await Promise.all([
        esperar(i % 3).then(() => pasar(alguien(), id, traslado(empresa))),
        esperar(i % 4).then(() =>
          quita
            ? dueno('PATCH', rutaDe(empresa), { version: 1, credito: null })
            : jefa()('POST', archivar(empresa)),
        ),
      ]);
      const [monto] = await debe(empresa);
      expect(monto).toBe(paso.estado === 200 ? 240_000 : 0);
      if (quita) {
        sinFuga(otro, 200, 'quitar el crédito');
        if (paso.estado !== 200) niega(paso, 409, 'folio.empresa_sin_credito');
      } else if (paso.estado === 200) niega(otro, 409, 'compania.con_saldo');
      else niega(paso, 409, 'folio.empresa_archivada');
      const [{ archivada } = { archivada: null }] = await consultar<{ archivada: boolean | null }>(
        'SELECT archivada FROM companias WHERE id = $1',
        [empresa],
      );
      expect(archivada && monto > 0).toBe(false);
      await sinSobras(alguien(), id);
    }
  });
});

it('mientras se vende por ella y se pasa en las dos sedes, nadie se bloquea ni hay 500', async () => {
  const empresa = await fiada();
  const [a, b] = [
    await Promise.all(veces(4, () => aqui.conLlegada(alguien(), { companiaId: empresa }))),
    await Promise.all(veces(3, () => alla.conLlegada(enPlaya(), { companiaId: empresa }))),
  ];
  const rs = await Promise.all([
    ...a.map(({ id }) => pasar(alguien(), id, traslado(empresa))),
    ...b.map(({ id }) => pasar(enPlaya(), id, traslado(empresa))),
    ...veces(6, () => reservar(alguien(), pedido(aqui.tipoId, { companiaId: empresa }))),
    ...veces(3, () => reservar(enPlaya(), pedido(alla.tipoId, { companiaId: empresa }))),
    ...veces(2, () => jefa()('PATCH', rutaDe(empresa), { version: 1, correo: 'otro@a.test' })),
  ]);
  expect(estados(rs.slice(0, 7))).toEqual({ 200: 7 });
  expect(estados(rs.slice(7, 16))).toEqual({ 201: 9 });
  expect(registroDesde(marca)).not.toMatch(/deadlock|40P01|55P03/);
});
