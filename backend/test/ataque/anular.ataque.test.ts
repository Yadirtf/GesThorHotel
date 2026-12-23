import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  anulaciones,
  anular,
  conMovimientos,
  inversoDe,
  niega,
  rutaAnular,
  sinFuga,
  type Tipo,
} from './apoyo-anular';
import { cargar, consumo, desdeHoy, limpiarFolios, pagar, pago, sinAnotar } from './apoyo-folios';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { conToken, despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { deLaApp, ipNueva, pedir, usarIpsDesde } from './cliente';

/** Quién puede anular y qué (#87): sin sesión, otro rol, otra sede, otra empresa y renglones que no son de esa cuenta. */
const { hotelA, hotelB } = inject('entorno');
const playa = hotelA.sedeSinRol;
const TIPOS = ['consumos', 'pagos'] as const;
type Cuenta = Awaited<ReturnType<typeof conMovimientos>> & { readonly id: string };
let dueno: Llamar;
let admin: Llamar;
let ana: Empleado;
let tipoId: string;
let mia: Cuenta;
let otra: Cuenta;
let vecina: Cuenta;
let ajena: Cuenta;

const cuentaNueva = async (llamar: Llamar, tipo = tipoId): Promise<Cuenta> => {
  const id = await desdeHoy(llamar, tipo);
  return { id, ...(await conMovimientos(llamar, id)) };
};

usarIpsDesde(4864);
beforeAll(async () => {
  await limpiarFolios();
  dueno = await como('dueno');
  admin = await como('administrador');
  ({ tipoId } = await enVenta(dueno, 10));
  const enPlaya = await enVenta(await como('dueno', 'hotelA', playa), 2);
  const enB = await enVenta(await como('dueno', 'hotelB'), 2);
  ana = (await recepcionistas(1))[0]!;
  mia = await cuentaNueva(ana.llamar);
  otra = await cuentaNueva(ana.llamar);
  vecina = await cuentaNueva((await recepcionistas(1, 'hotelA', playa))[0]!.llamar, enPlaya.tipoId);
  ajena = await cuentaNueva((await recepcionistas(1, 'hotelB'))[0]!.llamar, enB.tipoId);
});
afterAll(async () => {
  await despedir();
  await limpiarFolios();
});

async function cerradas(llamar: Llamar, estado: number, muestra: string, c = mia) {
  for (const tipo of TIPOS) {
    const r = await anular(llamar, c.id, tipo, c[tipo]);
    sinFuga(r, estado, `${muestra} ${tipo}`);
    expect(r.texto, muestra).not.toMatch(/240000|5000\.00|Agua|"movimientos"|"saldo"/);
  }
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
        await cerradas(conToken(token, hotelA.sedeId), 401, `token ${token.slice(0, 8)}`);
      const Cookie = `__Host-gesthor_sesion=${ana.token}`;
      const cabeceras = { ...deLaApp(), Cookie, 'X-Gesthor-Sede': hotelA.sedeId };
      const cuerpo = { motivo: 'repetido' };
      for (const tipo of TIPOS) {
        const ruta = rutaAnular(mia.id, tipo, mia[tipo]);
        sinFuga(await pedir('POST', ruta, { cuerpo, cabeceras, desde: ipNueva() }), 401, 'cookie');
      }
    }));

  it('ama de llaves, mantenimiento, contador o sin rol: 403 en las dos', () =>
    sinAnotar(async () => {
      const roles = ['ama-de-llaves', 'mantenimiento', 'contador', null];
      const personal = await recepcionistas(roles.length);
      for (const [i, { miembroId, llamar }] of personal.entries()) {
        const rol = roles[i];
        await (rol
          ? consultar('UPDATE roles_sede SET rol = $2 WHERE miembro_id = $1', [miembroId, rol])
          : consultar('DELETE FROM roles_sede WHERE miembro_id = $1', [miembroId]));
        await cerradas(llamar, 403, rol ?? 'sin rol');
      }
    }));

  it('recepción no anula un pago, ni el suyo, ni con trucos; un consumo sí', async () => {
    const c = await cuentaNueva(ana.llamar);
    await sinAnotar(async () => {
      for (const id of [c.pagos, c.consumos, randomUUID(), 'x'])
        for (const cuerpo of [{ motivo: 'repetido' }, {}])
          sinFuga(await anular(ana.llamar, c.id, 'pagos', id, cuerpo), 403, `pago ${id}`);
      niega(await anular(ana.llamar, c.id, 'consumos', c.pagos), 404, NO_ESTA);
    });
    const r = await anular(ana.llamar, c.id, 'consumos', c.consumos);
    sinFuga(r, 200, 'consumo');
    expect(r.json?.saldo).toBe('140000.00');
    expect(r.cabeceras['cache-control']).toContain('no-store');
  });

  it('dueño y administrador anulan las dos cosas', async () => {
    for (const llamar of [dueno, admin]) {
      const c = await cuentaNueva(ana.llamar);
      const saldos = [];
      for (const tipo of TIPOS) {
        const r = await anular(llamar, c.id, tipo, c[tipo]);
        sinFuga(r, 200, tipo);
        saldos.push(r.json?.saldo);
      }
      expect(saldos).toEqual(['140000.00', '240000.00']);
      expect(await anulaciones(c.id)).toEqual([2, 2]);
    }
  });
});

const NO_ESTA = 'folio.movimiento_no_encontrado';
describe('ids ajenos', () => {
  it('la sede de otro en la cabecera: 403', () =>
    sinAnotar(async () => {
      for (const sede of [playa, hotelB.sedeId, randomUUID(), `${hotelA.sedeId},${playa}`])
        for (const c of [mia, vecina, ajena])
          await cerradas(conToken(ana.token, sede), 403, sede, c);
    }));

  it('la reserva de otra sede o empresa responde igual que una inventada', () =>
    sinAnotar(async () => {
      const nada = await anular(dueno, randomUUID(), 'pagos', randomUUID());
      niega(nada, 404, 'folio.reserva_no_encontrada');
      const enB = await como('dueno', 'hotelB');
      for (const [llamar, c] of [
        [dueno, vecina],
        [dueno, ajena],
        [enB, mia],
      ] as const)
        for (const tipo of TIPOS)
          expect((await anular(llamar, c.id, tipo, c[tipo])).texto).toBe(nada.texto);
    }));

  it('un renglón de otra reserva, sede o empresa, o del otro tipo: igual que uno inventado', () =>
    sinAnotar(async () => {
      for (const tipo of TIPOS) {
        const nada = await anular(admin, mia.id, tipo, randomUUID());
        niega(nada, 404, NO_ESTA);
        const delOtro: Tipo = tipo === 'pagos' ? 'consumos' : 'pagos';
        for (const id of [otra[tipo], vecina[tipo], ajena[tipo], mia[delOtro], mia.id])
          expect((await anular(admin, mia.id, tipo, id)).texto, `${tipo} ${id}`).toBe(nada.texto);
      }
    }));
});

it('una anulación no se anula, ni su id sirve para anotar otra cosa', async () => {
  const c = await cuentaNueva(ana.llamar);
  const jefa = await como('dueno');
  for (const tipo of TIPOS) {
    const inverso = inversoDe(await anular(jefa, c.id, tipo, c[tipo]), c[tipo]);
    await sinAnotar(async () => {
      for (const motivo of ['repetido', 'otra-cuenta'])
        niega(await anular(jefa, c.id, tipo, inverso, { motivo }), 409, 'folio.es_anulacion');
      const uno = { movimientoId: inverso };
      const saldoVisto = tipo === 'pagos' ? '240000.00' : '140000.00';
      niega(await cargar(ana.llamar, c.id, consumo(uno)), 409, 'folio.id_en_uso');
      const abono = pago({ ...uno, monto: '100000.00', saldoVisto });
      niega(await pagar(ana.llamar, c.id, abono), 409, 'folio.id_en_uso');
    });
  }
  expect(await anulaciones(c.id)).toEqual([2, 2]);
});
