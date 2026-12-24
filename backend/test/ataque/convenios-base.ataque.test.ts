import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { type CompaniaPedida, conCompania, vaciarCompanias } from './apoyo-companias';
import { conConvenio, conveniosEnBase, puesto, sinTocar } from './apoyo-convenios';
import { resultadoSql } from './apoyo-disponibilidad';
import type { Llamar } from './apoyo-invitaciones';
import { gerentes, type PlanPedido } from './apoyo-planes';
import { despedir } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Con las credenciales de la API robadas (#92): qué deja hacer la base sobre los convenios. */
const { hotelA, hotelB } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
const enCentro = { empresaId, activa: centro };
const ambas = { ...enCentro, sedes: [centro, playa] };
const [SIN_PERMISO, SIN_LLAVE] = ['42501', '23503'];
const OTROS = ['gesthor_worker', 'gesthor_lectura', 'gesthor_sesion'] as const;
const LEER = 'SELECT 1 FROM public.convenios';
const INSERTAR = `INSERT INTO public.convenios (empresa_id, sede_id, compania_id, plan_id) VALUES ($1, $2, $3, $4)`;
let mia: CompaniaPedida;
let libre: CompaniaPedida;
let ajena: CompaniaPedida;
let suyo: PlanPedido;
let vecino: PlanPedido;
let ajeno: PlanPedido;

usarIpsDesde(20736);
beforeAll(async () => {
  await restaurarHoteles();
  await vaciarCompanias();
  const admin: Llamar = (await gerentes(1))[0]!.llamar;
  const enPlaya = await como('dueno', 'hotelA', playa);
  const deB = await como('dueno', 'hotelB');
  mia = await conCompania(admin);
  libre = await conCompania(admin);
  ajena = await conCompania(deB);
  suyo = await conConvenio(admin);
  vecino = await conConvenio(enPlaya);
  ajeno = await conConvenio(deB);
  await puesto(admin, mia.companiaId, suyo.planId);
  await puesto(enPlaya, mia.companiaId, vecino.planId);
  await puesto(deB, ajena.companiaId, ajeno.planId);
});
afterAll(async () => {
  await restaurarHoteles();
  await vaciarCompanias();
  await despedir();
});

describe('permisos', () => {
  it('la clase del plan no se cambia, ni el convenio de empresa, de sede o de hotel', () =>
    sinTocar(async () => {
      for (const sql of [
        'UPDATE public.planes SET convenio = false',
        'UPDATE public.planes SET convenio = convenio, descuento = 5',
        'UPDATE public.convenios SET compania_id = compania_id',
        'UPDATE public.convenios SET sede_id = sede_id',
        'UPDATE public.convenios SET empresa_id = empresa_id',
        'TRUNCATE public.convenios',
        'DROP POLICY borrar_en_sede_activa ON public.convenios',
        'ALTER TABLE public.convenios DISABLE ROW LEVEL SECURITY',
        'ALTER TABLE public.convenios DROP CONSTRAINT convenios_plan',
      ])
        for (const rol of ['gesthor_app', ...OTROS])
          expect(await resultadoSql(enCentro, sql, [], rol), `${rol} ${sql}`).toBe(SIN_PERMISO);
    }));

  it('ningún otro rol los lee ni los toca', () =>
    sinTocar(async () => {
      const valores = [empresaId, centro, libre.companiaId, suyo.planId];
      for (const rol of OTROS)
        for (const [sql, con] of [
          ...([[LEER, []]] as const),
          ...([['DELETE FROM public.convenios', []]] as const),
          [INSERTAR, valores] as const,
          ['UPDATE public.convenios SET plan_id = plan_id', []] as const,
        ])
          expect(await resultadoSql(enCentro, sql, [...con], rol), `${rol} ${sql}`).toBe(
            SIN_PERMISO,
          );
    }));
});

describe('aislamiento', () => {
  it('cada contexto ve solo lo suyo', async () => {
    expect(await conveniosEnBase()).toHaveLength(3);
    expect(await resultadoSql(enCentro, LEER)).toBe(1);
    expect(await resultadoSql(ambas, LEER)).toBe(2);
    for (const c of [{}, { empresaId }, { empresaId: hotelB.empresaId, activa: centro }])
      expect(await resultadoSql(c, LEER), JSON.stringify(c)).toBe(0);
  });

  it('de otra sede u otro hotel no se cambia, no se borra ni se crea', () =>
    sinTocar(async () => {
      for (const { planId } of [vecino, ajeno])
        for (const sql of [
          'UPDATE public.convenios SET plan_id = plan_id WHERE plan_id = $1',
          'DELETE FROM public.convenios WHERE plan_id = $1',
        ])
          expect(await resultadoSql(ambas, sql, [planId]), sql).toBe(0);
      for (const [valores, codigo] of [
        [[empresaId, playa, libre.companiaId, vecino.planId], SIN_PERMISO],
        [[hotelB.empresaId, hotelB.sedeId, ajena.companiaId, ajeno.planId], SIN_PERMISO],
        [[empresaId, centro, ajena.companiaId, suyo.planId], SIN_LLAVE],
        [[empresaId, centro, libre.companiaId, vecino.planId], SIN_LLAVE],
        [[empresaId, centro, libre.companiaId, ajeno.planId], SIN_LLAVE],
      ] as const)
        expect(await resultadoSql(ambas, INSERTAR, [...valores]), valores.join()).toBe(codigo);
      const cambiar = `${INSERTAR} ON CONFLICT (empresa_id, sede_id, compania_id) DO UPDATE SET plan_id = excluded.plan_id`;
      const enVecina = [empresaId, playa, mia.companiaId, vecino.planId];
      expect(await resultadoSql(ambas, cambiar, enVecina)).toBe(SIN_PERMISO);
      const aVecino = 'UPDATE public.convenios SET plan_id = $1';
      expect(await resultadoSql(enCentro, aVecino, [vecino.planId])).toBe(SIN_LLAVE);
    }));
});
