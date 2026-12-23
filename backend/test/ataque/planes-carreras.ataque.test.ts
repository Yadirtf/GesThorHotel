import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { estados, eventosDe } from './apoyo-habitaciones';
import { codigo, type Llamar } from './apoyo-invitaciones';
import {
  activosDe,
  archivado,
  conPlan,
  gerentes,
  plan,
  PLANES,
  planesEnBase,
  porTurnos,
  rutaDe,
  sinFuga,
  vaciarPlanes,
} from './apoyo-planes';
import { despedir } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Planes a la vez (#79): nombre, tope, reintentos y ajustar contra archivar. */
const { hotelA } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
let alguien: () => Llamar;

usarIpsDesde(238);
beforeAll(async () => {
  await restaurarHoteles();
  alguien = porTurnos(await gerentes(8));
});
beforeEach(vaciarPlanes);
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

const aLaVez = (n: number, pedir: (i: number) => Promise<Respuesta>) =>
  Promise.all(Array.from({ length: n }, (_, i) => pedir(i)));
const limpias = (rs: readonly Respuesta[], posibles: readonly number[]) => {
  for (const r of rs) {
    expect(posibles, r.texto).toContain(r.estado);
    sinFuga(r, r.estado, 'carrera');
  }
};

describe('crear a la vez', () => {
  it('el mismo nombre: entra uno, los demás 409; en otra sede sí cabe', async () => {
    const nombres = ['Con desayuno', 'CON DESAYUNO', ' con  desayuno '];
    const rs = await aLaVez(20, (i) => alguien()('POST', PLANES, plan({ nombre: nombres[i % 3] })));
    expect(estados(rs)).toEqual({ 201: 1, 409: 19 });
    limpias(rs, [201, 409]);
    expect(await activosDe(centro)).toHaveLength(1);
    await conPlan(await como('dueno', 'hotelA', playa), { nombre: nombres[0] });
  });

  it('veinte distintos a la vez: solo diez; al archivar uno cabe otro y nada más', async () => {
    const rs = await aLaVez(20, () => alguien()('POST', PLANES, plan()));
    expect(estados(rs)).toEqual({ 201: 10, 409: 10 });
    expect(new Set(rs.filter((r) => r.estado === 409).map(codigo))).toEqual(
      new Set(['plan.tope_alcanzado']),
    );
    const [uno] = await activosDe(centro);
    sinFuga(await alguien()('POST', archivado(uno!.id)), 204, 'archivar');
    const otros = await aLaVez(5, () => alguien()('POST', PLANES, plan()));
    expect(estados(otros)).toEqual({ 201: 1, 409: 4 });
    expect(await activosDe(centro)).toHaveLength(10);
  });

  it('el mismo id: una fila y un evento; con otros datos o ya archivado, 409', async () => {
    const p = plan();
    const rs = await aLaVez(12, (i) =>
      alguien()('POST', PLANES, i % 2 ? p : { ...p, planId: p.planId.toUpperCase() }),
    );
    expect(estados(rs)).toEqual({ 201: 12 });
    expect(new Set(rs.map((r) => r.texto)).size).toBe(1);
    expect(await eventosDe(empresaId, p.planId)).toEqual(['tarifas.plan-creado']);
    for (const otro of [{ noReembolsable: true }, { descuento: 11 }, { nombre: 'Otro' }])
      expect(codigo(await alguien()('POST', PLANES, { ...p, ...otro }))).toBe('plan.id_en_uso');
    const veces = await aLaVez(6, () => alguien()('POST', archivado(p.planId)));
    expect(estados(veces)).toEqual({ 204: 6 });
    expect(await eventosDe(empresaId, p.planId)).toEqual([
      'tarifas.plan-archivado',
      'tarifas.plan-creado',
    ]);
    const revivir = await alguien()('POST', PLANES, p);
    sinFuga(revivir, 409, 'revivir');
    expect(codigo(revivir)).toBe('plan.id_en_uso');
  });

  it('ajustar contra archivar: queda archivado y ningún ajuste llega después', async () => {
    const p = await conPlan(alguien());
    const rs = await aLaVez(16, (i) =>
      i === 7
        ? alguien()('POST', archivado(p.planId))
        : alguien()('PATCH', rutaDe(p.planId), { descuento: i + 11 }),
    );
    limpias(rs, [200, 204, 404]);
    const fila = (await planesEnBase()).find((f) => f.id === p.planId)!;
    expect(fila.archivado).toBe(true);
    const ajustes = rs.filter((r) => r.estado === 200).map((r) => r.json!.descuento);
    expect([p.descuento, ...ajustes]).toContain(fila.descuento);
    const eventos = await eventosDe(empresaId, p.planId);
    expect(eventos).toHaveLength(2 + ajustes.length);
  });
});
