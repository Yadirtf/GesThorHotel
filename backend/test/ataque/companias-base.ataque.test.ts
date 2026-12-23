import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  type CompaniaPedida,
  conCompania,
  nitNuevo,
  sinTocar,
  vaciarCompanias,
} from './apoyo-companias';
import { resultadoSql } from './apoyo-disponibilidad';
import { gerentes } from './apoyo-planes';
import { despedir } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Con las credenciales de la API robadas (#92): qué deja hacer la base sobre las empresas. */
const { hotelA, hotelB } = inject('entorno');
const enA = { empresaId: hotelA.empresaId, activa: hotelA.sedeId };
const [SIN_PERMISO, REPETIDO, FUERA_DE_RANGO] = ['42501', '23505', '23514'];
const ROLES = ['gesthor_app', 'gesthor_worker', 'gesthor_lectura', 'gesthor_sesion'] as const;
let mia: CompaniaPedida;
let ajena: CompaniaPedida;

usarIpsDesde(8448);
beforeAll(async () => {
  await restaurarHoteles();
  await vaciarCompanias();
  mia = await conCompania((await gerentes(1))[0]!.llamar);
  ajena = await conCompania(await como('dueno', 'hotelB'));
});
afterAll(async () => {
  await vaciarCompanias();
  await despedir();
  await restaurarHoteles();
});

const INSERTAR = `INSERT INTO public.companias (empresa_id, id, nit, razon_social, correo, telefono, plazo_dias, cupo)
                  VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`;
const fila = (cambios: Record<string, unknown> = {}) =>
  Object.values({
    ...{ empresa: hotelA.empresaId, id: randomUUID(), nit: nitNuevo(), nombre: 'Agencia' },
    ...{ correo: 'a@b.co', telefono: null, plazo: 30, cupo: '1000' },
    ...cambios,
  });

describe('permisos', () => {
  it('el NIT no se corrige y nada se borra ni se desprotege, con ningún rol', () =>
    sinTocar(async () => {
      for (const rol of ROLES)
        for (const sql of [
          "UPDATE public.companias SET nit = '900373913'",
          'UPDATE public.companias SET id = gen_random_uuid()',
          'UPDATE public.companias SET empresa_id = empresa_id',
          'DELETE FROM public.companias',
          'TRUNCATE public.companias',
          'DROP POLICY aislamiento ON public.companias',
          'ALTER TABLE public.companias DISABLE ROW LEVEL SECURITY',
          'ALTER TABLE public.companias DROP CONSTRAINT companias_nit',
          `INSERT INTO public.companias (empresa_id, id, nit, razon_social, correo, archivada)
             VALUES ('${hotelA.empresaId}', gen_random_uuid(), '900373913', 'Nace', 'a@b.co', true)`,
        ])
          expect(await resultadoSql(enA, sql, [], rol), `${rol} ${sql}`).toBe(SIN_PERMISO);
      for (const rol of ROLES.slice(1)) {
        expect(await resultadoSql(enA, 'TABLE public.companias', [], rol), rol).toBe(SIN_PERMISO);
        expect(await resultadoSql(enA, INSERTAR, fila(), rol), rol).toBe(SIN_PERMISO);
      }
      const pisar = `${INSERTAR} ON CONFLICT (empresa_id, id) DO UPDATE SET nit = excluded.nit`;
      expect(await resultadoSql(enA, pisar, fila({ id: mia.companiaId }))).toBe(SIN_PERMISO);
    }));
});

describe('aislamiento', () => {
  it('cada contexto lee y cambia solo lo suyo', () =>
    sinTocar(async () => {
      const LEER = 'SELECT 1 FROM public.companias';
      expect(await resultadoSql(enA, LEER)).toBe(1);
      expect(await resultadoSql({}, LEER)).toBe(0);
      for (const cambio of ['archivada = true', 'cupo = 1', 'version = 9'])
        expect(
          await resultadoSql(enA, `UPDATE public.companias SET ${cambio} WHERE id = $1`, [
            ajena.companiaId,
          ]),
        ).toBe(0);
      const deB = fila({ empresa: hotelB.empresaId });
      expect(await resultadoSql(enA, INSERTAR, deB)).toBe(SIN_PERMISO);
    }));

  it('valores imposibles y NIT repetido: la base los rechaza', () =>
    sinTocar(async () => {
      for (const cambios of [
        ...['0', '-1', '0.99', '1000.50', '1000000001', 'NaN'].map((cupo) => ({ cupo })),
        ...[0, -1, 91].map((plazo) => ({ plazo })),
        { plazo: null },
        ...['12345', '0123456', '900373913-4', '1'.repeat(16), '900373913\n'].map((nit) => ({
          nit,
        })),
        ...['x', ' Agencia', 'x'.repeat(201)].map((nombre) => ({ nombre })),
        ...['a@b', 'a b@c.co', 'a@b.co\n', 'ñ@b.co'].map((correo) => ({ correo })),
        ...['3001234567', '+0', '+573001234567 '].map((telefono) => ({ telefono })),
        { correo: null },
      ])
        expect(await resultadoSql(enA, INSERTAR, fila(cambios)), JSON.stringify(cambios)).toBe(
          FUERA_DE_RANGO,
        );
      expect(await resultadoSql(enA, INSERTAR, fila({ nit: mia.nit }))).toBe(REPETIDO);
    }));
});
