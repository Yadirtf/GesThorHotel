import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { type CompaniaPedida, conCompania, vaciarCompanias } from './apoyo-companias';
import { resultadoSql, type TipoSembrado } from './apoyo-disponibilidad';
import { consultar } from './apoyo-habitaciones';
import { companiaDeReserva } from './apoyo-reserva-compania';
import { despedir, enVenta, recepcionistas, sinVender, vendida } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Con las credenciales de la API robadas (#92): qué deja hacer la base con la empresa de una reserva. */
const { hotelA, hotelB } = inject('entorno');
const enA = { empresaId: hotelA.empresaId, activa: hotelA.sedeId };
const deB = { empresaId: hotelB.empresaId, activa: hotelB.sedeId };
const [SIN_PERMISO, SIN_PADRE] = ['42501', '23503'];
const ROLES = ['gesthor_app', 'gesthor_worker', 'gesthor_lectura', 'gesthor_sesion'];
let tipo: TipoSembrado;
let mia: CompaniaPedida;
let otra: CompaniaPedida;
let ajena: CompaniaPedida;
let reservaId: string;

usarIpsDesde(18944);
beforeAll(async () => {
  await restaurarHoteles();
  await vaciarCompanias();
  const admin = await como('administrador');
  mia = await conCompania(admin);
  otra = await conCompania(admin);
  ajena = await conCompania(await como('dueno', 'hotelB'));
  tipo = await enVenta(await como('dueno'), 2);
  const { llamar } = (await recepcionistas(1))[0]!;
  const { companiaId } = mia;
  reservaId = (await vendida(llamar, tipo.tipoId, { companiaId })).p.reservaId;
});
afterAll(async () => {
  await restaurarHoteles();
  await vaciarCompanias();
  await despedir();
});
const CREAR = `INSERT INTO public.reservas
    (empresa_id, sede_id, id, numero, tipo_id, personas, politica, compania_id)
  VALUES ($1, $2, $3, 5000, $4, 2, 1, $5)`;
const fila = (companiaId: string, id: string = randomUUID()) => [
  ...[hotelA.empresaId, hotelA.sedeId, id, tipo.tipoId, companiaId],
];

describe('reservas.compania_id', () => {
  it('cambiarla, quitarla o borrar la reserva: sin permiso para ningún rol', () =>
    sinVender(async () => {
      for (const rol of ROLES)
        for (const [sql, valores] of [
          ['UPDATE public.reservas SET compania_id = $1', [otra.companiaId]],
          ['UPDATE public.reservas SET compania_id = NULL', []],
          ['UPDATE public.reservas SET compania_id = compania_id', []],
          ['DELETE FROM public.reservas WHERE id = $1', [reservaId]],
        ] as [string, unknown[]][])
          for (const contexto of [enA, deB, {}])
            expect(await resultadoSql(contexto, sql, valores, rol), `${rol} ${sql}`).toBe(
              SIN_PERMISO,
            );
      expect(await companiaDeReserva(reservaId)).toEqual([mia.companiaId]);
    }));

  it('ni con ON CONFLICT ni con MERGE', () =>
    sinVender(async () => {
      const valores = fila(otra.companiaId, reservaId);
      const pisar = `${CREAR} ON CONFLICT (empresa_id, id) DO UPDATE SET compania_id = excluded.compania_id`;
      expect(await resultadoSql(enA, pisar, valores)).toBe(SIN_PERMISO);
      const unir = `MERGE INTO public.reservas r USING (SELECT $1::uuid AS id, $2::uuid AS c) n ON r.id = n.id
                    WHEN MATCHED THEN UPDATE SET compania_id = n.c`;
      expect(await resultadoSql(enA, unir, [reservaId, otra.companiaId])).toBe(SIN_PERMISO);
    }));

  it('solo gesthor_app la escribe, y solo al crear', async () => {
    const permisos = await consultar<{ p: string }>(
      `SELECT r.rol || ' ' || v.permiso AS p
         FROM unnest($1::text[]) AS r(rol), unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'REFERENCES']) AS v(permiso)
        WHERE has_column_privilege(r.rol, 'public.reservas', 'compania_id', v.permiso) ORDER BY 1`,
      [ROLES],
    );
    expect(permisos.map(({ p }) => p)).toEqual(['gesthor_app INSERT', 'gesthor_app SELECT']);
  });

  it('la de otro hotel se rechaza igual que una inventada', () =>
    sinVender(async () => {
      for (const id of [ajena.companiaId, randomUUID(), hotelA.empresaId])
        expect(await resultadoSql(enA, CREAR, fila(id)), id).toBe(SIN_PADRE);
      // Mezclar los hoteles en la misma fila tampoco: RLS exige la empresa del contexto.
      const [, ...resto] = fila(ajena.companiaId);
      expect(await resultadoSql(enA, CREAR, [hotelB.empresaId, ...resto])).toBe(SIN_PERMISO);
    }));

  it('desde otro hotel o sin contexto no se lee', async () => {
    const leer = 'SELECT compania_id FROM public.reservas WHERE compania_id IS NOT NULL';
    expect(await resultadoSql(enA, leer)).toBe(1);
    for (const contexto of [deB, {}, { empresaId: hotelA.empresaId }])
      expect(await resultadoSql(contexto, leer)).toBe(0);
    const unida = `SELECT c.razon_social FROM public.companias c WHERE c.id = $1`;
    expect(await resultadoSql(deB, unida, [mia.companiaId])).toBe(0);
  });

  it('la llave no se quita, y una empresa con reservas no se borra ni siendo superusuario', async () => {
    for (const sql of [
      'ALTER TABLE public.reservas DROP CONSTRAINT reservas_compania',
      'ALTER TABLE public.reservas DROP COLUMN compania_id',
      'DELETE FROM public.companias',
    ])
      expect(await resultadoSql(enA, sql), sql).toBe(SIN_PERMISO);
    await expect(
      consultar('DELETE FROM companias WHERE id = $1', [mia.companiaId]),
    ).rejects.toMatchObject({ code: SIN_PADRE });
    await expect(
      consultar('UPDATE reservas SET compania_id = $2 WHERE id = $1', [
        reservaId,
        ajena.companiaId,
      ]),
    ).rejects.toMatchObject({ code: SIN_PADRE });
  });
});
