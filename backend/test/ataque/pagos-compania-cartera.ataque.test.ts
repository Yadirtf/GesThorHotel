import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { cursor } from './apoyo-auditoria';
import { atacadas } from './apoyo-cambios';
import { comoRol } from './apoyo-disponibilidad';
import { entrarCon, marcado } from './apoyo-dispositivos';
import { cajasAbiertas } from './apoyo-folios';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { ANOTAR, deudora, fiarle, inversoDe, pagoDe, retenido } from './apoyo-pagos-compania';
import { abrirConPin, limpiarPines, personaConPin } from './apoyo-pin';
import { conToken, despedir } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import {
  limpiarTraslados,
  CARTERA,
  conRoles,
  estadoDe,
  hotelListo,
  niega,
  sinFuga,
} from './apoyo-traslados';
import { ipNueva, pedir, type Respuesta, usarIpsDesde } from './cliente';

/** El estado de cuenta con pagos adentro (#101, 0056): quién lo ve, qué suma y hasta dónde llega su cursor. */
const { hotelA } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
/** Lo de 0056: ni en una respuesta. */
const FUGA =
  /pagos?_(de_)?compania|deudas?_(de_)?compania|turno|cuentaId|registrado_|anula|empresaId/i;
let dueno: Llamar;
let ana: Awaited<ReturnType<typeof conRoles>>;
let aqui: string;
let alla: string;
let empresa: string;
const suyos = { centro: randomUUID(), playa: randomUUID(), anulado: randomUUID() };

type Renglon = {
  id: string;
  clase: string;
  sedeId: string;
  monto: string;
  deshecho: object | null;
};
const renglones = (r: Respuesta) => (sinFuga(r, 200, 'estado'), r.json!.renglones as Renglon[]);
const anotar = (sede: string, compania: string, cambios: object) =>
  comoRol({ empresaId, activa: sede, usuario: ana.cuentaId }, (c) =>
    c.query(ANOTAR, pagoDe(compania, { sede, ...cambios })),
  );

usarIpsDesde(37376);
beforeAll(async () => {
  await limpiarPines();
  await limpiarTraslados();
  dueno = await como('dueno');
  ana = await conRoles('recepcion', 'recepcion');
  aqui = await (await hotelListo(dueno, 1)).reservada(ana.llamar);
  const h = await hotelListo(await como('dueno', 'hotelA', playa), 1);
  alla = await h.reservada(ana.enOtra);
  for (const reserva of [aqui, alla]) await cajasAbiertas(reserva);
  empresa = await deudora(aqui, '10000');
  await fiarle(empresa, alla, '500000');
  await anotar(centro, empresa, { id: suyos.centro, monto: '1500' });
  await anotar(centro, empresa, { id: suyos.anulado, monto: '333', medio: 'nequi' });
  await anotar(centro, empresa, inversoDe(suyos.anulado, '333'));
  await anotar(playa, empresa, retenido({ id: suyos.playa, monto: '75000' }));
});
afterAll(async () => {
  await despedir();
  await limpiarPines();
  await limpiarTraslados();
});

describe('quién lo ve', () => {
  it('recepción, ama de llaves y mantenimiento: ni la lista ni el estado, aunque lo hayan recibido', async () => {
    for (const rol of ['recepcion', 'ama-de-llaves', 'mantenimiento'] as const) {
      const e = await conRoles(rol, 'contador');
      for (const r of [await e.llamar('GET', CARTERA), await estadoDe(e.llamar, empresa)]) {
        sinFuga(r, 403, rol);
        expect(r.texto).not.toMatch(/saldo|8500|1500|razonSocial/);
      }
    }
    sinFuga(await estadoDe(ana.llamar, empresa), 403, 'quien lo recibió');
  });

  it('con PIN, sin token o desde otro hotel: nada', async () => {
    const caja = await marcado((await entrarCon(hotelA)).token);
    const luis = await personaConPin();
    const { token } = await abrirConPin(caja.cookie, luis);
    const conPin = conToken(token, centro);
    for (const cambio of [null, 'administrador']) {
      if (cambio)
        await consultar('UPDATE roles_sede SET rol = $2 WHERE miembro_id = $1', [
          ...[luis.miembroId, cambio],
        ]);
      for (const r of [await conPin('GET', CARTERA), await estadoDe(conPin, empresa)])
        expect([401, 403], r.texto).toContain(r.estado);
    }
    await consultar('DELETE FROM roles_sede WHERE miembro_id = $1', [luis.miembroId]);
    for (const ruta of [CARTERA, `${CARTERA}/${empresa}`])
      expect((await pedir('GET', ruta, { desde: ipNueva() })).estado).toBe(401);
    const deB = await como('dueno', 'hotelB');
    niega(await estadoDe(deB, empresa), 404, 'folio.empresa_no_encontrada');
    expect((await deB('GET', CARTERA)).texto).not.toContain(empresa);
  });

  it('todavía no hay ruta que escriba: ni pagar ni anular', async () => {
    for (const [metodo, ruta] of [
      ...[
        ['POST', 'pagos'],
        ['PUT', 'pagos'],
        ['DELETE', `pagos/${suyos.centro}`],
      ],
      ['POST', `pagos/${suyos.centro}/anulacion`],
    ] as [string, string][])
      expect((await dueno(metodo, `${CARTERA}/${empresa}/${ruta}`, {})).estado, ruta).toBe(404);
  });
});

describe('lo que dice', () => {
  it('cada quien suma lo de sus sedes y de las demás solo el total', async () => {
    const r = await estadoDe(dueno, empresa);
    expect(renglones(r).map((x) => [x.clase, x.monto])).toHaveLength(5);
    expect(r.json).toMatchObject({
      ...{ saldo: '433500.00', saldoEnSede: '8500.00', enOtrasSedes: '0.00' },
    });
    expect(r.texto).not.toMatch(FUGA);
    const conta = await conRoles('contador', 'recepcion');
    const suya = await estadoDe(conta.llamar, empresa);
    expect(suya.json).toMatchObject({
      ...{ saldo: '8500.00', saldoEnSede: '8500.00', enOtrasSedes: '425000.00' },
    });
    expect(new Set(renglones(suya).map((x) => x.sedeId))).toEqual(new Set([centro]));
    for (const dato of [suyos.playa, playa, '75000', 'retefuente'])
      expect(suya.texto).not.toContain(dato);
    const lista = await conta.llamar('GET', CARTERA);
    sinFuga(lista, 200, 'lista');
    expect(lista.json!.empresas).toContainEqual(
      expect.objectContaining({ companiaId: empresa, saldo: '8500.00' }),
    );
    const anulado = renglones(suya).find((x) => x.id === suyos.anulado);
    expect(anulado?.deshecho).toMatchObject({ motivo: 'repetido' });
  });

  it('la que paga todo en una sede sale de la lista de quien solo ve esa', async () => {
    const otra = await deudora(aqui, '100');
    await fiarle(otra, alla, '100');
    await anotar(centro, otra, { monto: '100' });
    const conta = await conRoles('contador');
    expect((await conta.llamar('GET', CARTERA)).texto).not.toContain(otra);
    expect((await dueno('GET', CARTERA)).texto).toContain(otra);
    expect((await estadoDe(conta.llamar, otra)).json).toMatchObject({
      ...{ saldo: '0.00', enOtrasSedes: '100.00' },
    });
  });
});

describe('el cursor', () => {
  it('uno inventado con el id de un pago de la otra sede no lo muestra', async () => {
    const conta = await conRoles('contador', 'recepcion');
    for (const e of ['2199-12-31T23:59:59.999Z', new Date(Date.now() + 1000).toISOString()])
      for (const i of [suyos.playa, suyos.playa.toUpperCase(), randomUUID()]) {
        const r = await estadoDe(conta.llamar, empresa, cursor({ e, i }));
        expect(renglones(r)).toHaveLength(3);
        for (const x of renglones(r)) expect(x.sedeId).toBe(centro);
        expect(r.json!.saldo).toBe('8500.00');
      }
    const antes = await estadoDe(
      conta.llamar,
      empresa,
      cursor({ e: '2025-01-01T00:00:00.000Z', i: suyos.playa }),
    );
    expect([renglones(antes), antes.json!.saldo]).toEqual([[], '8500.00']);
  });

  it('ciento veinte del mismo milisegundo, de las dos tablas: ni uno repetido ni perdido', async () => {
    const muchas = await deudora(aqui, '1000');
    await consultar(
      `INSERT INTO traslados_folio SELECT (jsonb_populate_record(t, jsonb_build_object('id', gen_random_uuid()))).*
         FROM traslados_folio t, generate_series(1, 59) WHERE compania_id = $1`,
      [muchas],
    );
    await consultar(
      `INSERT INTO pagos_compania (empresa_id, sede_id, id, compania_id, monto, retencion, registrado_en, registrado_por)
       SELECT empresa_id, sede_id, gen_random_uuid(), compania_id, 1, 'reteica', registrado_en, registrado_por
         FROM traslados_folio WHERE compania_id = $1 AND empresa_id = ANY($2)`,
      [muchas, atacadas()],
    );
    const vistos: string[] = [];
    let siguiente: string | undefined;
    for (let pagina = 0; pagina < 4; pagina += 1) {
      const r = await estadoDe(dueno, muchas, siguiente);
      vistos.push(...renglones(r).map((x) => x.id));
      expect(r.json!.saldo).toBe('59940.00');
      if (r.json!.siguiente === null) break;
      siguiente = r.json!.siguiente as string;
    }
    expect([vistos.length, new Set(vistos).size]).toEqual([120, 120]);
  });
});
