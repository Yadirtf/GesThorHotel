import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  archivar,
  type CompaniaPedida,
  conCompania,
  reactivar,
  vaciarCompanias,
} from './apoyo-companias';
import {
  conConvenio,
  CONVENIOS,
  niega,
  ofrecidos,
  planDe,
  poner,
  puesto,
  rutaDe,
  sinFuga,
  sinTocar,
} from './apoyo-convenios';
import type { Llamar } from './apoyo-invitaciones';
import { archivado, conPlan, gerentes, type PlanPedido } from './apoyo-planes';
import { conToken, despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como, restaurarHoteles, tokenDe } from './apoyo-sedes';
import { cuerpoDe } from './apoyo-tarifas';
import { pedir, usarIpsDesde } from './cliente';

/** Tarifas de convenio (#92, entrega 3b): de otro hotel, de otra sede, archivadas, sin permiso y sin sesión. */
const { hotelA, hotelB } = inject('entorno');
const playa = hotelA.sedeSinRol;
const SIN_COMPANIA = 'convenio.compania_no_disponible';
const SIN_PLAN = 'convenio.plan_no_disponible';
let admin: Llamar;
let enPlaya: Llamar;
let deB: Llamar;
let ana: Empleado;
let mia: CompaniaPedida;
let ajena: CompaniaPedida;
let suyo: PlanPedido;
let publico: PlanPedido;
let vecino: PlanPedido;
let ajeno: PlanPedido;

usarIpsDesde(19456);
beforeAll(async () => {
  await restaurarHoteles();
  await vaciarCompanias();
  admin = (await gerentes(1))[0]!.llamar;
  enPlaya = await como('dueno', 'hotelA', playa);
  deB = await como('dueno', 'hotelB');
  ana = (await recepcionistas(1))[0]!;
  await enVenta(admin, 2);
  mia = await conCompania(admin);
  ajena = await conCompania(deB, { razonSocial: 'Secreto Del Vecino' });
  suyo = await conConvenio(admin);
  publico = await conPlan(admin);
  vecino = await conConvenio(enPlaya);
  ajeno = await conConvenio(deB, { nombre: 'Secreto De B' });
  await puesto(deB, ajena.companiaId, ajeno.planId);
});
afterAll(async () => {
  await restaurarHoteles();
  await vaciarCompanias();
  await despedir();
});

describe('empresa de otro hotel', () => {
  it('leer, poner y quitar: el mismo 404 que una inventada', () =>
    sinTocar(async () => {
      const inventada = await admin('GET', rutaDe(randomUUID()));
      niega(inventada, 404, SIN_COMPANIA);
      const raros = ['x', '%00', '__proto__', `${mia.companiaId}%20`, `{${mia.companiaId}}`];
      for (const id of [
        ...[ajena.companiaId, ajena.companiaId.toUpperCase(), hotelA.empresaId, suyo.planId],
        ...[...raros, encodeURIComponent("' OR 1=1--")],
      ])
        for (const r of [
          await admin('GET', rutaDe(id)),
          await poner(admin, id, suyo.planId),
          await poner(admin, id, null),
        ]) {
          niega(r, 404, SIN_COMPANIA, id);
          expect(cuerpoDe(r)).toEqual(cuerpoDe(inventada));
        }
    }));

  it('cotizar con ella no trae el convenio del vecino ni dice que existe', async () => {
    expect(await ofrecidos(ana.llamar, ajena.companiaId)).toEqual([publico.planId]);
    expect(await ofrecidos(ana.llamar, randomUUID())).toEqual([publico.planId]);
  });
});

describe('planes que no se pueden poner', () => {
  it('de otra sede, de otro hotel, para todos, archivado o inventado: el mismo 409', () =>
    sinTocar(async () => {
      const viejo = await conConvenio(admin);
      sinFuga(await admin('POST', archivado(viejo.planId)), 204, 'archivar');
      const inventado = await poner(admin, mia.companiaId, randomUUID());
      for (const p of [vecino, ajeno, publico, viejo]) {
        const r = await poner(admin, mia.companiaId, p.planId);
        niega(r, 409, SIN_PLAN, p.nombre);
        expect(cuerpoDe(r)).toEqual(cuerpoDe(inventado));
      }
    }));
});

describe('cada sede tiene el suyo', () => {
  it('poner y quitar en una no se ve ni cambia en la otra', async () => {
    const c = await conCompania(admin);
    await puesto(admin, c.companiaId, suyo.planId);
    expect((await enPlaya('GET', rutaDe(c.companiaId))).json).toEqual({ plan: null });
    await puesto(enPlaya, c.companiaId, null);
    await puesto(enPlaya, c.companiaId, vecino.planId);
    expect((await admin('GET', rutaDe(c.companiaId))).json).toMatchObject({
      plan: { planId: suyo.planId, convenio: true },
    });
    expect((await planDe(c.companiaId)).sort()).toEqual([suyo.planId, vecino.planId].sort());
    await puesto(admin, c.companiaId, null);
    expect(await planDe(c.companiaId)).toEqual([vecino.planId]);
    expect(await ofrecidos(ana.llamar, c.companiaId)).toEqual([publico.planId]);
  });
});

describe('empresa archivada', () => {
  it('no se le pone ni se le cambia; se le puede quitar', async () => {
    const c = await conCompania(admin);
    const otro = await conConvenio(admin);
    await puesto(admin, c.companiaId, suyo.planId);
    sinFuga(await admin('POST', archivar(c.companiaId)), 204, 'archivar');
    await sinTocar(async () => {
      for (const { planId } of [suyo, otro, publico])
        niega(await poner(admin, c.companiaId, planId), 404, SIN_COMPANIA);
    });
    await puesto(admin, c.companiaId, null);
    expect(await planDe(c.companiaId)).toEqual([]);
    sinFuga(await admin('POST', reactivar(c.companiaId)), 204, 'reactivar');
    await puesto(admin, c.companiaId, otro.planId);
  });
});

describe('quién puede', () => {
  it('sin sesión 401; recepción, otra sede sin rol u otro hotel 403, sin decir si existe', () =>
    sinTocar(async () => {
      const cuerpo = { planId: suyo.planId };
      const rotas = [undefined, 'Bearer x', 'Bearer eyJhbGciOiJub25lIn0.e30.'];
      for (const metodo of ['GET', 'PUT'] as const) {
        const con = metodo === 'PUT' ? cuerpo : undefined;
        for (const Authorization of rotas) {
          const cabeceras = {
            'X-Gesthor-Sede': hotelA.sedeId,
            ...(Authorization ? { Authorization } : {}),
          };
          const r = await pedir(metodo, rutaDe(mia.companiaId), { cuerpo: con, cabeceras });
          sinFuga(r, 401, `${metodo} ${Authorization}`);
        }
        const delAdmin = await tokenDe('administrador');
        const respuestas = [
          await ana.llamar(metodo, rutaDe(mia.companiaId), con),
          await ana.llamar(metodo, rutaDe(ajena.companiaId), con),
          await conToken(delAdmin, playa)(metodo, rutaDe(mia.companiaId), con),
          await conToken(delAdmin, hotelB.sedeId)(metodo, rutaDe(ajena.companiaId), con),
        ];
        for (const r of respuestas) sinFuga(r, 403, metodo);
        expect(cuerpoDe(respuestas[1]!)).toEqual(cuerpoDe(respuestas[0]!));
      }
    }));

  it('no hay lista ni otros métodos', async () => {
    for (const [metodo, ruta] of [
      ['GET', CONVENIOS],
      ['POST', CONVENIOS],
      ['DELETE', rutaDe(mia.companiaId)],
      ['PATCH', rutaDe(mia.companiaId)],
    ] as const)
      sinFuga(await admin(metodo, ruta), 404, `${metodo} ${ruta}`);
  });
});
