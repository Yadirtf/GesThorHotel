import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cuerpo, cotizar, guardada, limpiar, mover, niega as niegaCambio } from './apoyo-cambios';
import { archivar, type CompaniaPedida, conCompania, vaciarCompanias } from './apoyo-companias';
import { confirmar, lote } from './apoyo-confirmar';
import { CON_DESCUENTO, conConvenio, ofrecidos, puesto, sinFuga } from './apoyo-convenios';
import type { TipoSembrado } from './apoyo-disponibilidad';
import { agregar, crear, habitaciones, pedidoGrupo, vendido, venta } from './apoyo-grupos';
import type { Llamar } from './apoyo-invitaciones';
import { archivado, conPlan, gerentes, type PlanPedido, rutaDe as planRuta } from './apoyo-planes';
import {
  choque,
  despedir,
  enVenta,
  pedido,
  recepcionistas,
  reservar,
  sinVender,
  vendida,
} from './apoyo-reservas';
import { usarIpsDesde } from './cliente';

/** Vender con la tarifa de otro (#92, ADR-0026 puntos 17 y 18): un convenio nunca se le ofrece a quien no lo tiene. */
const NO_HAY = 'reserva.plan_no_disponible';
let admin: Llamar;
let ana: Llamar;
let eva: Llamar;
let tipo: TipoSembrado;
let una: CompaniaPedida;
let otra: CompaniaPedida;
let sin: CompaniaPedida;
let deUna: PlanPedido;
let deOtra: PlanPedido;
let publico: PlanPedido;

usarIpsDesde(19712);
beforeAll(async () => {
  await limpiar();
  await vaciarCompanias();
  admin = (await gerentes(1))[0]!.llamar;
  [ana, eva] = (await recepcionistas(2)).map((e) => e.llamar) as [Llamar, Llamar];
  tipo = await enVenta(admin, 30);
  [una, otra, sin] = [await conCompania(admin), await conCompania(admin), await conCompania(admin)];
  [deUna, deOtra] = [await conConvenio(admin), await conConvenio(admin)];
  publico = await conPlan(admin, { suplemento: null });
  await puesto(admin, una.companiaId, deUna.planId);
  await puesto(admin, otra.companiaId, deOtra.planId);
});
afterAll(async () => {
  await limpiar();
  await vaciarCompanias();
  await despedir();
});
/** Los tres planes valen lo mismo: solo se distinguen por a quién se le ofrecen. */
const con = (planId: string | null, companiaId: string | null, cambios = {}) =>
  pedido(tipo.tipoId, { planId, companiaId, totalVisto: CON_DESCUENTO, ...cambios });

describe('de quién es', () => {
  it('la cotización trae el de la empresa y los de todos, nunca el de otra', async () => {
    const todos = publico.planId;
    expect(await ofrecidos(ana)).toEqual([todos]);
    expect(await ofrecidos(ana, sin.companiaId)).toEqual([todos]);
    expect(await ofrecidos(ana, una.companiaId)).toEqual([todos, deUna.planId].sort());
    expect(await ofrecidos(ana, otra.companiaId.toUpperCase())).toEqual(
      [todos, deOtra.planId].sort(),
    );
  });

  it('venderlo sin empresa, con la que no lo tiene o con una inventada: 409, como uno inventado', () =>
    sinVender(async () => {
      const inventado = await reservar(ana, con(randomUUID(), una.companiaId));
      choque(inventado, NO_HAY);
      for (const p of [
        con(deUna.planId, null),
        con(deUna.planId, otra.companiaId),
        con(deUna.planId, sin.companiaId),
        con(deUna.planId, null, { totalVisto: '1.00' }),
      ])
        expect((await reservar(ana, p)).json).toEqual(inventado.json);
      const nadie = con(deUna.planId, randomUUID());
      choque(await reservar(ana, nadie), 'reserva.compania_no_disponible');
      const cara = con(deUna.planId, una.companiaId, { totalVisto: '240000.00' });
      choque(await reservar(ana, cara), 'reserva.precio_cambio');
    }));

  it('la empresa lo compra, y también puede elegir el de todos', async () => {
    for (const { planId, nombre } of [deUna, publico]) {
      const { r } = await vendida(ana, tipo.tipoId, con(planId, una.companiaId));
      expect(r.json).toMatchObject({ total: CON_DESCUENTO, plan: { nombre } });
    }
  });

  it('un grupo o unas apartadas sin esa empresa no lo usan por ningún camino', async () => {
    const { p } = await vendido(ana, tipo.tipoId);
    const apartadas = await lote(ana, tipo.tipoId, 2);
    const suma = { planId: deUna.planId, totalVisto: '432000.00' };
    await sinVender(async () => {
      const pares = habitaciones(tipo.tipoId, 2);
      choque(await crear(ana, pedidoGrupo(pares, suma)), NO_HAY);
      choque(await agregar(ana, p.grupoId, venta(pares, suma)), NO_HAY);
      choque(await confirmar(ana, apartadas, 2, suma), NO_HAY);
      const deOtraEmpresa = { ...suma, companiaId: otra.companiaId };
      choque(await crear(ana, pedidoGrupo(pares, deOtraEmpresa)), NO_HAY);
      sinFuga(await crear(ana, pedidoGrupo(pares, { ...suma, convenio: true })), 400, 'de más');
    });
  });
});

describe('lo vendido conserva su plan', () => {
  it('sin convenio, con otro o con la empresa archivada: el reintento y las fechas usan el suyo', async () => {
    const c = await conCompania(admin);
    await puesto(admin, c.companiaId, deUna.planId);
    const { p, r } = await vendida(eva, tipo.tipoId, con(deUna.planId, c.companiaId));
    await puesto(admin, c.companiaId, deOtra.planId);
    await sinVender(async () => {
      const nueva = { ...p, reservaId: randomUUID() };
      choque(await reservar(eva, nueva), NO_HAY);
    });
    await puesto(admin, c.companiaId, null);
    expect((await reservar(eva, p)).json).toEqual(r.json);
    sinFuga(await admin('POST', archivar(c.companiaId)), 204, 'archivar empresa');
    expect((await reservar(eva, p)).json).toEqual(r.json);
    const { habitacion } = await guardada(p.reservaId);
    const visto = await cotizar(eva, p.reservaId, habitacion, [10, 13]);
    sinFuga(visto, 200, 'cotizar cambio');
    const alargar = cuerpo(habitacion, [10, 13], { totalVisto: '324000.00' });
    sinFuga(await mover(eva, p.reservaId, alargar), 200, 'alargar');
    expect((await guardada(p.reservaId)).total).toBe('324000.00');
  });

  it('archivado el plan: no se agregan noches, sí se quitan, y el reintento recibe lo vendido', async () => {
    const c = await conCompania(admin);
    const plan = await conConvenio(admin);
    await puesto(admin, c.companiaId, plan.planId);
    const { p, r } = await vendida(eva, tipo.tipoId, con(plan.planId, c.companiaId));
    sinFuga(await admin('POST', archivado(plan.planId)), 204, 'archivar');
    expect((await reservar(eva, p)).json).toEqual(r.json);
    const { habitacion } = await guardada(p.reservaId);
    const alargar = cuerpo(habitacion, [10, 13], { totalVisto: '324000.00' });
    niegaCambio(await mover(eva, p.reservaId, alargar), 'reserva.plan_archivado');
    const acortar = cuerpo(habitacion, [10, 11], { totalVisto: '108000.00' });
    sinFuga(await mover(eva, p.reservaId, acortar), 200, 'acortar');
    expect((await guardada(p.reservaId)).total).toBe('108000.00');
  });

  it('subirle el precio después no toca lo vendido y rige para la siguiente', async () => {
    const c = await conCompania(admin);
    const plan = await conConvenio(admin);
    await puesto(admin, c.companiaId, plan.planId);
    const { p, r } = await vendida(eva, tipo.tipoId, con(plan.planId, c.companiaId));
    sinFuga(await admin('PATCH', planRuta(plan.planId), { descuento: 5 }), 200, 'ajustar');
    expect((await reservar(eva, p)).json).toEqual(r.json);
    const vieja = { ...p, reservaId: randomUUID() };
    choque(await reservar(eva, vieja), 'reserva.precio_cambio');
    sinFuga(await reservar(eva, { ...vieja, totalVisto: '228000.00' }), 201, 'precio nuevo');
  });
});
