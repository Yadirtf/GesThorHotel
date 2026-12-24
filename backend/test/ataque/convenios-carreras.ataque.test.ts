import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { archivar, conCompania, vaciarCompanias } from './apoyo-companias';
import {
  CON_DESCUENTO,
  conConvenio,
  hechosDe,
  niega,
  ofrecidos,
  planDe,
  poner,
  puesto,
  sinFuga,
} from './apoyo-convenios';
import { dia, type TipoSembrado } from './apoyo-disponibilidad';
import { consultar, estados } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import {
  activosDe,
  archivado,
  conPlan,
  gerentes,
  plan,
  PLANES,
  type PlanPedido,
  porTurnos,
  vaciarPlanes,
} from './apoyo-planes';
import {
  cruces,
  despedir,
  enVenta,
  pedido,
  piezas,
  recepcionistas,
  reservar,
} from './apoyo-reservas';
import { restaurarHoteles } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Convenios a la vez (#92): poner, cambiar, archivar y vender en el mismo instante, y el tope de 20. */
const { empresaId, sedeId } = inject('entorno').hotelA;
let admin: () => Llamar;
let vende: () => Llamar;
let tipo: TipoSembrado;

usarIpsDesde(20224);
beforeAll(async () => {
  await restaurarHoteles();
  await vaciarCompanias();
  admin = porTurnos(await gerentes(8));
  vende = porTurnos(await recepcionistas(6));
  tipo = await enVenta(admin(), 20);
});
beforeEach(async () => {
  await consultar('DELETE FROM convenios WHERE empresa_id = $1', [empresaId]);
  await vaciarPlanes();
});
afterAll(async () => {
  await restaurarHoteles();
  await vaciarCompanias();
  await despedir();
});
const aLaVez = (n: number, pedir: (i: number) => Promise<Respuesta>) =>
  Promise.all(Array.from({ length: n }, (_, i) => pedir(i)));
/** Cada hecho parte de donde quedó el anterior, y el último es lo guardado. */
async function encadenados(companiaId: string, final: string | null): Promise<number> {
  const hechos = (await hechosDe(companiaId)).map((h) => h.carga);
  const saltos = new Map(hechos.map((h) => [String(h.anterior), h.nueva]));
  if (hechos.length > 0 && saltos.size === hechos.length) {
    let en: unknown = null;
    for (let i = 0; i < hechos.length; i += 1) en = saltos.get(String(en));
    expect(en).toBe(final);
  }
  for (const h of hechos) expect(h.anterior).not.toBe(h.nueva);
  return hechos.length;
}

describe('poner a la vez', () => {
  it('el mismo diez veces: un solo hecho; quitarlo diez veces, otro', async () => {
    const { companiaId } = await conCompania(admin());
    const p = await conConvenio(admin());
    for (const planId of [p.planId, null]) {
      const rs = await aLaVez(10, () => poner(admin(), companiaId, planId));
      expect(estados(rs)).toEqual({ 200: 10 });
      for (const r of rs) expect(r.json).toEqual(rs[0]!.json);
    }
    expect((await hechosDe(companiaId)).map((h) => h.carga)).toEqual([
      { companiaId, planAnteriorId: null, planId: p.planId, anterior: null, nueva: p.nombre },
      { companiaId, planAnteriorId: p.planId, planId: null, anterior: p.nombre, nueva: null },
    ]);
  });

  it('cuatro distintos: queda uno y los hechos cuentan el camino', async () => {
    const { companiaId } = await conCompania(admin());
    const planes: PlanPedido[] = [];
    for (let i = 0; i < 4; i += 1) planes.push(await conConvenio(admin()));
    const rs = await aLaVez(4, (i) => poner(admin(), companiaId, planes[i]!.planId));
    expect(estados(rs)).toEqual({ 200: 4 });
    const [queda, ...mas] = await planDe(companiaId);
    expect(mas).toEqual([]);
    const { nombre } = planes.find((p) => p.planId === queda)!;
    expect(await encadenados(companiaId, nombre)).toBe(4);
  });

  it('ponerlo mientras se archiva el plan: nunca queda uno archivado ni da 500', async () => {
    for (let i = 0; i < 12; i += 1) {
      const cs = [await conCompania(admin()), await conCompania(admin())];
      const p = await conConvenio(admin());
      const [a, ...rs] = await Promise.all([
        esperar(i % 3).then(() => admin()('POST', archivado(p.planId))),
        ...cs.map((c, j) =>
          esperar((i + j) % 4).then(() => poner(admin(), c.companiaId, p.planId)),
        ),
      ]);
      sinFuga(a, 204, 'archivar');
      for (const r of rs) if (r.estado !== 200) niega(r, 409, 'convenio.plan_no_disponible');
      for (const c of cs) expect(await planDe(c.companiaId)).toEqual([]);
    }
  });

  it('ponerlo mientras se archiva la empresa: responde limpio y no se le vende', async () => {
    const p = await conConvenio(admin());
    for (let i = 0; i < 8; i += 1) {
      const { companiaId } = await conCompania(admin());
      const [r, a] = await Promise.all([
        poner(admin(), companiaId, p.planId),
        esperar(i % 4).then(() => admin()('POST', archivar(companiaId))),
      ]);
      sinFuga(a, 204, 'archivar');
      if (r.estado !== 200) niega(r, 404, 'convenio.compania_no_disponible');
      const venta = pedido(tipo.tipoId, {
        planId: p.planId,
        companiaId,
        totalVisto: CON_DESCUENTO,
      });
      niega(await reservar(vende(), venta), 409, 'reserva.compania_no_disponible');
    }
  });
});

describe('vender a la vez', () => {
  it('mientras se archiva o se le quita: se vende completa con su plan, o no se vende', async () => {
    const vistos = new Set<number>();
    for (let i = 0; i < 14; i += 1) {
      const { companiaId } = await conCompania(admin());
      const p = await conConvenio(admin());
      await puesto(admin(), companiaId, p.planId);
      const venta = pedido(tipo.tipoId, {
        ...{ planId: p.planId, companiaId, totalVisto: CON_DESCUENTO },
        ...{ entrada: dia(20 + 3 * i), salida: dia(22 + 3 * i) },
      });
      const quitar = () =>
        i % 2 ? poner(admin(), companiaId, null) : admin()('POST', archivado(p.planId));
      const [r, q] = await Promise.all([
        esperar(i % 4 < 2 ? 0 : i).then(() => reservar(vende(), venta)),
        esperar(i % 4 < 2 ? i : 0).then(quitar),
      ]);
      vistos.add(r.estado);
      sinFuga(q, i % 2 ? 200 : 204, 'quitar');
      if (r.estado === 201)
        expect(r.json).toMatchObject({ total: CON_DESCUENTO, plan: { nombre: p.nombre } });
      else niega(r, 409, 'reserva.plan_no_disponible');
      expect(await ofrecidos(vende(), companiaId)).toEqual([]);
    }
    expect([...vistos].sort(), 'si nunca coinciden no probó nada').toEqual([201, 409]);
    for (const v of await piezas(empresaId))
      expect([v.noches, v.estadias, v.eventos]).toEqual([2, 1, 1]);
    expect(await cruces()).toBe(0);
  });
});

describe('topes', () => {
  it('24 en dos olas: quedan 20; los 10 de todos tienen su propio lugar', async () => {
    const convenio = { convenio: true };
    // En dos olas: la fila de una sede admite unas veinte escrituras a la vez y a las demás les pide reintentar.
    const crear = (n: number) => aLaVez(n, () => admin()('POST', PLANES, plan(convenio)));
    const rs = [...(await crear(12)), ...(await crear(12))];
    expect(estados(rs)).toEqual({ 201: 20, 409: 4 });
    for (const r of rs.filter((x) => x.estado === 409)) niega(r, 409, 'plan.tope_convenios');
    const todos = await aLaVez(12, () => admin()('POST', PLANES, plan()));
    expect(estados(todos)).toEqual({ 201: 10, 409: 2 });
    for (const r of todos.filter((x) => x.estado === 409)) niega(r, 409, 'plan.tope_alcanzado');
    const activos = await activosDe(sedeId);
    expect(activos).toHaveLength(30);
    sinFuga(await admin()('POST', archivado(activos[0]!.id)), 204, 'archivar');
    const cual = (activos[0] as unknown as { convenio: boolean }).convenio;
    await conPlan(admin(), { convenio: cual });
    niega(await admin()('POST', PLANES, plan(convenio)), 409, 'plan.tope_convenios');
  });
});
