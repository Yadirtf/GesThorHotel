import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { type CompaniaPedida, conCompania, vaciarCompanias } from './apoyo-companias';
import { resultadoSql } from './apoyo-disponibilidad';
import { consultar } from './apoyo-habitaciones';
import {
  asociadaEnBase,
  fotoHuespedes,
  limpiarHuespedes,
  ponerContacto,
  sembrarAsociada,
  sembrarFicha,
} from './apoyo-huespedes';
import { como, restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Con las credenciales de la API robadas (#92): qué deja hacer la base con la empresa de un huésped. */
const { hotelA, hotelB } = inject('entorno');
const enA = { empresaId: hotelA.empresaId, activa: hotelA.sedeId };
const [SIN_PERMISO, SIN_PADRE, NO_ES_UUID] = ['42501', '23503', '22P02'];
const PONER = 'UPDATE public.huespedes SET compania_id = $2 WHERE id = $1';
let mia: CompaniaPedida;
let ajena: CompaniaPedida;
let deA: string;
let deB: string;

usarIpsDesde(17152);
beforeAll(async () => {
  await restaurarHoteles();
  await limpiarHuespedes();
  await vaciarCompanias();
  mia = await conCompania(await como('administrador'));
  ajena = await conCompania(await como('dueno', 'hotelB'));
  deA = (await sembrarFicha('hotelA', await ponerContacto('hotelA'))).huespedId;
  deB = (await sembrarFicha('hotelB', await ponerContacto('hotelB'))).huespedId;
});
afterAll(async () => {
  await limpiarHuespedes();
  await vaciarCompanias();
  await restaurarHoteles();
});
async function sinCambios(trabajo: () => Promise<void>): Promise<void> {
  const foto = async () => [await fotoHuespedes('hotelA'), await fotoHuespedes('hotelB')];
  const antes = await foto();
  await trabajo();
  expect(await foto()).toEqual(antes);
}

describe('la columna compania_id', () => {
  it('solo gesthor_app la cambia: los demás roles ni la leen', () =>
    sinCambios(async () => {
      for (const rol of ['gesthor_worker', 'gesthor_lectura', 'gesthor_sesion'])
        for (const [sql, valores] of [
          [PONER, [deA, mia.companiaId]],
          ['SELECT compania_id FROM public.huespedes', []],
        ] as const)
          expect(await resultadoSql(enA, sql, [...valores], rol), `${rol} ${sql}`).toBe(
            SIN_PERMISO,
          );
      const permisos = await consultar<{ rol: string; permiso: string }>(
        `SELECT grantee AS rol, privilege_type AS permiso FROM information_schema.column_privileges
          WHERE table_name = 'huespedes' AND column_name = 'compania_id'
            AND grantee IN ('PUBLIC', 'gesthor_app', 'gesthor_worker', 'gesthor_lectura', 'gesthor_sesion')
          ORDER BY 1, 2`,
        [],
      );
      expect(permisos.map((p) => `${p.rol} ${p.permiso}`)).toEqual([
        ...['gesthor_app SELECT', 'gesthor_app UPDATE'],
      ]);
    }));

  it('no se escribe al crear la ficha, ni con ON CONFLICT', () =>
    sinCambios(async () => {
      const crear = `INSERT INTO public.huespedes (empresa_id, id, nombres, telefono, compania_id)
                     VALUES ($1, $2, 'Colada', '+573001234567', $3)`;
      const valores = [hotelA.empresaId, randomUUID(), mia.companiaId];
      expect(await resultadoSql(enA, crear, valores)).toBe(SIN_PERMISO);
      expect(
        await resultadoSql(
          enA,
          `${crear} ON CONFLICT (empresa_id, id) DO UPDATE SET compania_id = excluded.compania_id`,
          [hotelA.empresaId, deA, mia.companiaId],
        ),
      ).toBe(SIN_PERMISO);
    }));

  it('la ajena se rechaza igual que una inventada, y la ficha ajena no se toca', () =>
    sinCambios(async () => {
      for (const id of [ajena.companiaId, randomUUID(), deB])
        expect(await resultadoSql(enA, PONER, [deA, id]), id).toBe(SIN_PADRE);
      expect(await resultadoSql(enA, PONER, [deA, 'x'])).toBe(NO_ES_UUID);
      for (const id of [mia.companiaId, ajena.companiaId, null])
        expect(await resultadoSql(enA, PONER, [deB, id])).toBe(0);
      expect(await resultadoSql({}, PONER, [deA, mia.companiaId])).toBe(0);
      expect(
        await resultadoSql(enA, 'SELECT 1 FROM public.huespedes WHERE compania_id IS NOT NULL'),
      ).toBe(0);
      const mover = 'UPDATE public.huespedes SET empresa_id = $2, compania_id = $3 WHERE id = $1';
      expect(await resultadoSql(enA, mover, [deA, hotelB.empresaId, ajena.companiaId])).toBe(
        SIN_PERMISO,
      );
    }));

  it('la llave no se quita, y una compañía con huéspedes no se puede borrar ni siendo superusuario', async () => {
    for (const sql of [
      'ALTER TABLE public.huespedes DROP CONSTRAINT huespedes_compania',
      'ALTER TABLE public.huespedes DROP COLUMN compania_id',
      'DELETE FROM public.companias',
    ])
      expect(await resultadoSql(enA, sql), sql).toBe(SIN_PERMISO);
    expect(await resultadoSql(enA, PONER, [deA, mia.companiaId])).toBe(1);
    await expect(
      consultar('DELETE FROM companias WHERE id = $1', [mia.companiaId]),
    ).rejects.toMatchObject({ code: SIN_PADRE });
    await expect(sembrarAsociada(deA, ajena.companiaId)).rejects.toMatchObject({ code: SIN_PADRE });
    expect((await asociadaEnBase(deA)).compania).toBe(mia.companiaId);
  });
});
