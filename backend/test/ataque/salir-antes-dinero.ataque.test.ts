import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { administradoras } from './apoyo-anular';
import { cuerpo, mover } from './apoyo-cambios';
import { devolucion, devolver } from './apoyo-devolver';
import { dia } from './apoyo-disponibilidad';
import { pagar, pago, turnos, ver } from './apoyo-folios';
import { vendido } from './apoyo-grupos';
import { consultar, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { alojada } from './apoyo-llegadas';
import { cajasAbiertas, pagado, pago as pagoDeEmpresa } from './apoyo-pagar-compania';
import { cuadra, pagarCuenta, repartida, saldos } from './apoyo-repartos';
import { despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import {
  niega,
  quienesSalen,
  type QuienesSalen,
  rutaSalida,
  salio,
  salir,
  sinFuga,
} from './apoyo-salidas';
import { como } from './apoyo-sedes';
import { precios, TARIFAS } from './apoyo-tarifas';
import {
  debe,
  deshacerPase,
  fiada,
  limpiarTraslados,
  pasada,
  pasar,
  traslado,
} from './apoyo-traslados';
import { usarIpsDesde } from './cliente';

/** Irse antes y el dinero (#102, ADR-0036): cuentas divididas, pagos de más, lo que debe una empresa y su tope. */
const marca = registroDesde().length;
const DEBE_EMPRESA = 'folio.deshacer_traslado';
let personal: Empleado[];
let jefa: Llamar;
let dueno: Llamar;
let h: QuienesSalen;
const alguien = turnos(() => personal);
const valen = (noches: number, precio = 120_000) => `${precio * noches}.00`;
const de = (hasta: number, precio = 120_000) => ({
  ...{ entrada: dia(-1), salida: dia(hasta), totalVisto: valen(hasta + 1, precio) },
});
const irse = (id: string, totalVisto = valen(1), salida = dia(0), versionVista = 2) =>
  alguien()('PUT', `${rutaSalida(id)}/anticipada`, { salida, totalVisto, versionVista });
/** Devuelve la reserva a esas noches desde el calendario. */
async function alargar(id: string, habitacionId: string, hasta: number) {
  const [fila] = await consultar<{ v: number }>(
    'SELECT version AS v FROM estadias WHERE reserva_id = $1',
    [id],
  );
  const cambios = { versionVista: fila!.v, totalVisto: valen(hasta + 1) };
  const r = await mover(alguien(), id, cuerpo(habitacionId, [-1, hasta], cambios));
  expect(r.estado, r.texto).toBe(200);
}

usarIpsDesde(45312);
beforeAll(async () => {
  await limpiarTraslados();
  dueno = await como('dueno');
  h = await quienesSalen(dueno, 20);
  personal = await recepcionistas(8);
  jefa = (await administradoras(1))[0]!.llamar;
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
});

describe('la cuenta dividida', () => {
  it('en porcentajes que no dan exacto: ni un peso de más ni de menos', async () => {
    const raro = await quienesSalen(dueno, 4);
    const r = await dueno('PATCH', TARIFAS, { precios: precios(raro.tipoId, '100001') });
    expect(r.estado, r.texto).toBe(200);
    for (const partes of [
      [33, 33, 34],
      [1, 99],
      [7, 13, 17, 29, 34],
      [0, 1, 99],
    ]) {
      const { id } = await raro.debiendo(alguien(), de(6, 100_001));
      await repartida(alguien(), id, 0, [null, ...partes]);
      const corta = await irse(id, valen(1, 100_001));
      sinFuga(corta, 200, 'irse');
      cuadra(corta);
      expect(saldos(corta).reduce((a, b) => a + b, 0)).toBe(100_001);
    }
  });

  it('a quien ya pagó su parte le sobra, y eso no paga lo de la otra', async () => {
    const { id } = await h.debiendo(alguien(), de(2));
    await repartida(alguien(), id, 0, [null, 50, 50]);
    sinFuga(await pagarCuenta(alguien(), id, 1, valen(1, 180_000)), 200, 'la primera');
    const corta = await irse(id);
    cuadra(corta);
    expect(saldos(corta)).toEqual([-120_000, 60_000]);
    niega(await salir(alguien(), id), 409, 'salida.saldo_pendiente');
    sinFuga(await pagarCuenta(alguien(), id, 2, '60000.00'), 200, 'la segunda');
    niega(await salir(alguien(), id), 409, 'salida.saldo_a_favor');
  });
});

it('pagó todo: no sale hasta que quien puede le devuelva; y si se alarga vuelve a deber', async () => {
  const { id, habitacionId } = await h.debiendo(alguien(), de(2));
  const todo = pago({ monto: valen(3), saldoVisto: valen(3) });
  sinFuga(await pagar(alguien(), id, todo), 200, 'pagar');
  sinFuga(await irse(id), 200, 'irse');
  niega(await salir(alguien(), id), 409, 'salida.saldo_a_favor');
  const vuelto = devolucion({ monto: valen(2), aFavorVisto: valen(2) });
  const sola = await devolver(alguien(), id, vuelto);
  expect(sola.estado, sola.texto).not.toBe(200);
  sinFuga(await devolver(jefa, id, vuelto), 200, 'devolver');
  await alargar(id, habitacionId, 2);
  expect((await ver(alguien(), id)).json?.saldo).toBe(valen(2));
  niega(await salir(alguien(), id), 409, 'salida.antes_de_tiempo');
  sinFuga(await irse(id, valen(1), dia(0), 4), 200, 'otra vez');
  await salio(alguien(), id);
});

describe('lo que debe una empresa', () => {
  it('no baja: ni entera, ni una sola cuenta, ni cuando ya la pagó', async () => {
    const empresa = await fiada();
    const [entera, media] = [
      await h.debiendo(alguien(), { ...de(2), companiaId: empresa }),
      await h.debiendo(alguien(), { ...de(2), companiaId: empresa }),
    ];
    const pase = await pasada(alguien(), entera.id, empresa, { saldoVisto: valen(3) });
    await repartida(alguien(), media.id, 0, [null, 99, 1]);
    const chico = { cuenta: 2, saldoVisto: '3600.00' };
    await pasada(alguien(), media.id, empresa, chico);
    for (const { id } of [entera, media]) niega(await irse(id), 409, DEBE_EMPRESA);
    await cajasAbiertas(entera.id);
    const debia = '363600.00';
    await pagado(jefa, empresa, pagoDeEmpresa({ monto: debia, saldoVisto: debia }));
    niega(await irse(entera.id), 409, DEBE_EMPRESA);
    const suelta = await deshacerPase(jefa, entera.id, pase.trasladoId);
    if (suelta.estado === 200) sinFuga(await irse(entera.id), 200, 'ya no la debe');
    else niega(await irse(entera.id), 409, DEBE_EMPRESA);
  });

  it('acortar, pasarla y alargar no elude el tope ni deja salir debiendo', async () => {
    const empresa = await fiada(valen(1));
    const con = { ...de(1), companiaId: empresa };
    const { id, habitacionId } = await h.debiendo(alguien(), con);
    const completa = await pasar(alguien(), id, traslado(empresa, { saldoVisto: valen(2) }));
    expect(completa.estado, completa.texto).toBe(409);
    sinFuga(await irse(id), 200, 'irse');
    await pasada(alguien(), id, empresa, { saldoVisto: valen(1) });
    await alargar(id, habitacionId, 1);
    const resto = await pasar(alguien(), id, traslado(empresa, { saldoVisto: valen(1) }));
    expect(resto.json?.codigo).toBe(completa.json?.codigo);
    niega(await irse(id), 409, DEBE_EMPRESA);
    niega(await salir(alguien(), id), 409, 'salida.antes_de_tiempo');
    expect((await debe(empresa))[0]).toBe(120_000);
    expect((await ver(alguien(), id)).json?.saldo).toBe(valen(1));
  });
});

it('en un grupo solo cambia la suya', async () => {
  const g = await quienesSalen(dueno, 2);
  const fechas = { entrada: dia(-1), salida: dia(1) };
  const { ids } = await vendido(alguien(), g.tipoId, 2, fechas);
  for (const id of ids) await alojada(alguien(), id, { yaEstaba: true });
  sinFuga(await irse(ids[0]!), 200, 'una');
  expect((await ver(alguien(), ids[0]!)).json?.saldo).toBe(valen(1));
  expect((await ver(alguien(), ids[1]!)).json?.saldo).toBe(valen(2));
});

it('ni un 500 en el registro', () => {
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)|"estado":500/);
});
