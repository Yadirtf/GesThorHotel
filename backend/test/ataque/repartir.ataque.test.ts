import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { correr } from './apoyo-cambios';
import {
  cargar,
  consumo,
  desdeHoy,
  limpiarFolios,
  niega,
  pagar,
  pago,
  sinAnotar,
  sinFuga,
  ver,
} from './apoyo-folios';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { consumido, guardados, repartida, repartir, reparto, rutaReparto } from './apoyo-repartos';
import { conToken, despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { deLaApp, ipNueva, pedir, usarIpsDesde } from './cliente';

/** Quién puede dividir la cuenta y de qué reserva (#96): sin sesión, otro rol, otra sede, otra empresa e ids ajenos. */
const { hotelA, hotelB } = inject('entorno');
const playa = hotelA.sedeSinRol;
const NO_ESTA = 'folio.movimiento_no_encontrado';
interface Cuenta {
  readonly id: string;
  readonly agua: string;
}
let ana: Empleado;
let enPlaya: Empleado;
let deB: Empleado;
let mia: Cuenta;
let otra: Cuenta;
let vecina: Cuenta;
let ajena: Cuenta;

const cuenta = async (llamar: Llamar, tipoId: string): Promise<Cuenta> => {
  const id = await desdeHoy(llamar, tipoId);
  return { id, agua: await consumido(llamar, id) };
};

usarIpsDesde(23552);
beforeAll(async () => {
  await limpiarFolios();
  const { tipoId } = await enVenta(await como('dueno'), 4);
  const vecino = await enVenta(await como('dueno', 'hotelA', playa), 2);
  const deAlla = await enVenta(await como('dueno', 'hotelB'), 2);
  ana = (await recepcionistas(1))[0]!;
  enPlaya = (await recepcionistas(1, 'hotelA', playa))[0]!;
  deB = (await recepcionistas(1, 'hotelB'))[0]!;
  mia = await cuenta(ana.llamar, tipoId);
  otra = await cuenta(ana.llamar, tipoId);
  vecina = await cuenta(enPlaya.llamar, vecino.tipoId);
  ajena = await cuenta(deB.llamar, deAlla.tipoId);
});
afterAll(async () => {
  await consultar("UPDATE sedes SET estado = 'activa' WHERE id = $1", [playa]);
  await despedir();
  await limpiarFolios();
});

async function cerrada(llamar: Llamar, c: Cuenta, estado: number, muestra: string) {
  const r = await repartir(llamar, c.id, 0, [null, 0, 100], [c.agua, 50, 50]);
  sinFuga(r, estado, muestra);
  expect(r.texto, muestra).not.toMatch(/240000|245000|Agua|"cuentas"|"saldo"/);
  return r;
}

describe('sin permiso', () => {
  it('sin token, alterado, sin firma o solo con la cookie (CSRF): 401', () =>
    sinAnotar(async () => {
      const [cabeza, carga, firma] = ana.token.split('.') as [string, string, string];
      const sinFirma = Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url');
      for (const token of [
        ...['', 'x.y.z', `${cabeza}.${carga}.`, `${sinFirma}.${carga}.`],
        `${cabeza}.${carga}.${[...firma].reverse().join('')}`,
      ])
        await cerrada(conToken(token, hotelA.sedeId), mia, 401, `token ${token.slice(0, 8)}`);
      const Cookie = `__Host-gesthor_sesion=${ana.token}`;
      const r = await pedir('POST', rutaReparto(mia.id), {
        cuerpo: reparto(0, [null, 0, 100]),
        cabeceras: { ...deLaApp(), Cookie, 'X-Gesthor-Sede': hotelA.sedeId },
        desde: ipNueva(),
      });
      sinFuga(r, 401, 'solo cookie');
    }));

  it('ama de llaves, mantenimiento, contador o sin rol: 403', () =>
    sinAnotar(async () => {
      const roles = ['ama-de-llaves', 'mantenimiento', 'contador', null];
      for (const [i, { miembroId, llamar }] of (await recepcionistas(4)).entries()) {
        const rol = roles[i];
        await (rol
          ? consultar('UPDATE roles_sede SET rol = $2 WHERE miembro_id = $1', [miembroId, rol])
          : consultar('DELETE FROM roles_sede WHERE miembro_id = $1', [miembroId]));
        await cerrada(llamar, mia, 403, rol ?? 'sin rol');
      }
    }));

  it('una sede desactivada: ni su recepción ni el dueño, y al volver sigue igual', async () => {
    const dueno = await como('dueno', 'hotelA', playa);
    // Con noches por delante la base no deja apagarla.
    await correr(vecina.id, -90, -88);
    await sinAnotar(async () => {
      await consultar("UPDATE sedes SET estado = 'inactiva' WHERE id = $1", [playa]);
      for (const llamar of [enPlaya.llamar, dueno]) await cerrada(llamar, vecina, 403, 'apagada');
      await consultar("UPDATE sedes SET estado = 'activa' WHERE id = $1", [playa]);
    });
    sinFuga(await ver(enPlaya.llamar, vecina.id), 200, 'encendida');
  });
});

describe('ids ajenos', () => {
  it('la sede de otro en la cabecera: 403', () =>
    sinAnotar(async () => {
      for (const sede of [playa, hotelB.sedeId, randomUUID(), `${hotelA.sedeId},${playa}`])
        for (const c of [mia, vecina]) await cerrada(conToken(ana.token, sede), c, 403, sede);
    }));

  it('la reserva de otra sede o empresa responde igual que una inventada', () =>
    sinAnotar(async () => {
      const dueno = await como('dueno');
      const nada = await cerrada(dueno, { ...mia, id: randomUUID() }, 404, 'inventada');
      expect(nada.json?.codigo).toBe('folio.reserva_no_encontrada');
      for (const [llamar, c] of [
        [dueno, vecina],
        [dueno, ajena],
        [deB.llamar, mia],
        [enPlaya.llamar, mia],
      ] as const)
        expect((await cerrada(llamar, c, 404, c.id)).texto).toBe(nada.texto);
      for (const id of ['x', `${mia.id}'--`, `${mia.id}%00`, '__proto__', 'a'.repeat(3000)])
        await cerrada(dueno, { ...mia, id }, 404, id.slice(0, 50));
    }));

  it('un consumo de otra reserva, sede o empresa, o un pago: igual que uno inventado', async () => {
    const abono = pago({ monto: '1000.00', saldoVisto: '245000.00' });
    sinFuga(await pagar(ana.llamar, mia.id, abono), 200, 'pago');
    await sinAnotar(async () => {
      const llamar = await como('administrador');
      const nada = await repartir(llamar, mia.id, 0, [randomUUID(), 0, 100]);
      niega(nada, 404, NO_ESTA);
      for (const ajeno of [otra.agua, vecina.agua, ajena.agua, abono.movimientoId, mia.id]) {
        const r = await repartir(llamar, mia.id, 0, [ajeno, 0, 100]);
        expect(r.texto, ajeno).toBe(nada.texto);
        // Con uno bueno al lado: todos o ninguno.
        const mezcla = await repartir(llamar, mia.id, 0, [null, 0, 100], [ajeno, 0, 100]);
        expect(mezcla.texto, ajeno).toBe(nada.texto);
      }
    });
  });

  it('el mismo id de consumo en dos empresas: cada una reparte el suyo', async () => {
    const gemelo = consumo({ movimientoId: mia.agua, monto: '7000.00' });
    sinFuga(await cargar(deB.llamar, ajena.id, gemelo), 200, 'gemelo');
    const antes = (await ver(ana.llamar, mia.id)).json;
    await repartida(deB.llamar, ajena.id, 0, [mia.agua, 0, 0, 100]);
    expect((await ver(ana.llamar, mia.id)).json).toEqual(antes);
    expect(await guardados(mia.id)).toEqual([0, 0, 0]);
  });
});
