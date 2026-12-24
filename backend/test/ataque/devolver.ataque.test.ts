import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { administradoras, anular, inversoDe, quitarAdministradoras } from './apoyo-anular';
import { condiciones, correr } from './apoyo-cambios';
import {
  aFavor,
  devolucion,
  devolver,
  devueltas,
  EN_USO,
  niega,
  rutaDevolver,
  sinFuga,
} from './apoyo-devolver';
import { limpiarFolios, pagar, pago, sinAnotar } from './apoyo-folios';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { conToken, despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { deLaApp, ipNueva, pedir, usarIpsDesde } from './cliente';

/** Quién puede devolver y de qué reserva (#236): sin sesión, otro rol, otra sede, otra empresa e ids ya usados. */
const { hotelA, hotelB } = inject('entorno');
const playa = hotelA.sedeSinRol;
type Cuenta = Awaited<ReturnType<typeof aFavor>>;
let ana: Empleado;
let enPlaya: Llamar;
let deB: Llamar;
let jefa: Empleado;
let mia: Cuenta;
let otra: Cuenta;
let vecina: Cuenta;
let ajena: Cuenta;

usarIpsDesde(25088);
beforeAll(async () => {
  await limpiarFolios();
  const armar = async (hotel: 'hotelA' | 'hotelB', sede: string) => {
    const dueno = await como('dueno', hotel, sede);
    await condiciones(dueno, { diasCancelacionGratis: 7 });
    return {
      tipoId: (await enVenta(dueno, 4)).tipoId,
      dueno,
    };
  };
  const [a, p, b] = [
    await armar('hotelA', hotelA.sedeId),
    await armar('hotelA', playa),
    await armar('hotelB', hotelB.sedeId),
  ];
  [ana, jefa] = (await administradoras(2)) as [Empleado, Empleado];
  // En la otra sede y la otra empresa, quien es su dueño.
  [enPlaya, deB] = [p.dueno, b.dueno];
  mia = await aFavor(ana.llamar, a.tipoId);
  otra = await aFavor(ana.llamar, a.tipoId);
  vecina = await aFavor(enPlaya, p.tipoId);
  ajena = await aFavor(deB, b.tipoId);
});
afterAll(async () => {
  await consultar("UPDATE sedes SET estado = 'activa' WHERE id = $1", [playa]);
  await despedir();
  await quitarAdministradoras();
  await limpiarFolios();
});

async function cerrada(llamar: Llamar, id: string, estado: number, muestra: string) {
  const r = await devolver(llamar, id);
  sinFuga(r, estado, muestra);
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
        await cerrada(conToken(token, hotelA.sedeId), mia.id, 401, `token ${token.slice(0, 8)}`);
      const Cookie = `__Host-gesthor_sesion=${ana.token}`;
      const r = await pedir('POST', rutaDevolver(mia.id), {
        cuerpo: devolucion(),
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
        await cerrada(llamar, mia.id, 403, rol ?? 'sin rol');
      }
    }));

  it('una sede desactivada: ni su recepción ni el dueño', async () => {
    const dueno = await como('dueno', 'hotelA', playa);
    await correr(vecina.id, -90, -88);
    await sinAnotar(async () => {
      // La app no la apagaría con cajas abiertas (#97): se ataca el estado, no cómo se llega a él.
      await consultar('ALTER TABLE sedes DISABLE TRIGGER sede_sin_cajas_abiertas', []);
      await consultar("UPDATE sedes SET estado = 'inactiva' WHERE id = $1", [playa]);
      await consultar('ALTER TABLE sedes ENABLE TRIGGER sede_sin_cajas_abiertas', []);
      for (const llamar of [enPlaya, dueno]) await cerrada(llamar, vecina.id, 403, 'apagada');
      await consultar("UPDATE sedes SET estado = 'activa' WHERE id = $1", [playa]);
    });
  });
});

describe('ids ajenos', () => {
  it('la sede de otro en la cabecera: 403', () =>
    sinAnotar(async () => {
      for (const sede of [playa, hotelB.sedeId, randomUUID(), `${hotelA.sedeId},${playa}`, ''])
        for (const { id } of [mia, vecina, ajena])
          expect([400, 403], sede).toContain(
            (await devolver(conToken(ana.token, sede), id)).estado,
          );
    }));

  it('la reserva de otra sede o empresa, o un id raro, responde igual que una inventada', () =>
    sinAnotar(async () => {
      const dueno = await como('dueno');
      const nada = await cerrada(dueno, randomUUID(), 404, 'inventada');
      expect(nada.json?.codigo).toBe('folio.reserva_no_encontrada');
      for (const [llamar, { id }] of [
        [dueno, vecina],
        [dueno, ajena],
        [deB, mia],
        [enPlaya, mia],
      ] as const)
        expect((await cerrada(llamar, id, 404, id)).texto).toBe(nada.texto);
      for (const id of ['x', `${mia.id}'--`, `${mia.id}%00`, '__proto__', 'a'.repeat(3000)])
        await cerrada(dueno, id, 404, id.slice(0, 50));
    }));
});

describe('ids ya usados', () => {
  it('el de un pago, de esta reserva, de otra, de otra sede o de una anulación: 409 y nada', async () => {
    const r = await anular(jefa.llamar, otra.id, 'pagos', otra.abono.movimientoId);
    sinFuga(r, 200, 'anular el pago de la otra');
    const inverso = inversoDe(r, otra.abono.movimientoId);
    await sinAnotar(async () => {
      for (const movimientoId of [
        ...[mia.abono.movimientoId, otra.abono.movimientoId, vecina.abono.movimientoId, inverso],
      ])
        for (const monto of ['192000.00', '1.00'])
          niega(
            await devolver(ana.llamar, mia.id, devolucion({ movimientoId, monto })),
            ...([409, EN_USO] as const),
          );
      // El inverso de un pago tiene la forma de una devolución: el mismo monto en contra, medio y cuenta.
      const gemela = devolucion({ movimientoId: inverso, monto: '240000.00' });
      niega(await devolver(ana.llamar, otra.id, gemela), 409, EN_USO);
    });
  });

  it('el mismo id en otra empresa no choca ni avisa; repetido es uno solo; con otro contenido, 409', async () => {
    const uno = devolucion({ movimientoId: ajena.abono.movimientoId, monto: '92000.00' });
    for (let i = 0; i < 3; i += 1) {
      const r = await devolver(ana.llamar, mia.id, i ? { ...uno, aFavorVisto: '1.00' } : uno);
      sinFuga(r, 200, `vez ${i}`);
      expect(r.json?.saldo).toBe('-100000.00');
    }
    const enMayusculas = { ...uno, movimientoId: uno.movimientoId.toUpperCase() };
    sinFuga(await devolver(ana.llamar, mia.id.toUpperCase(), enMayusculas), 200, 'mayúsculas');
    expect(await devueltas(mia.id)).toEqual([1, 0, 1, 0]);
    await sinAnotar(async () => {
      const visto = { aFavorVisto: '100000.00' };
      for (const cambio of [{ monto: '92001.00' }, { medio: 'nequi' }, { cuenta: 2 }])
        niega(await devolver(ana.llamar, mia.id, { ...uno, ...visto, ...cambio }), 409, EN_USO);
      niega(await devolver(ana.llamar, otra.id, uno), 409, EN_USO);
      niega(await devolver(enPlaya, vecina.id, uno), 409, EN_USO);
      // Tampoco se vuelve un pago: ni con su valor exacto.
      const { movimientoId } = uno;
      const abono = pago({ movimientoId, monto: '92000.00', saldoVisto: '92000.00' });
      niega(await pagar(ana.llamar, mia.id, abono), 409, EN_USO);
    });
  });
});
