import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { comoRol, resultadoSql } from './apoyo-disponibilidad';
import type { Llamar } from './apoyo-invitaciones';
import {
  aceptada,
  admin,
  conTipo,
  entregar,
  fila,
  fotoTodo,
  limpiarImportaciones,
} from './apoyo-importaciones';
import { despedir } from './apoyo-reservas';
import { usarIpsDesde } from './cliente';

/** La carga desde Excel (#78) para quien ya tiene SQL con un rol de la API o forja un evento. */
const { hotelA, hotelB } = inject('entorno');
const SIN_PERMISO = '42501';
const TABLA = 'importaciones_habitaciones';
const enCentro = { empresaId: hotelA.empresaId, activa: hotelA.sedeId };
const dos = { ...enCentro, sedes: [hotelA.sedeId, hotelA.sedeSinRol] };
let centro: Llamar;
let playa: Llamar;
let deB: Llamar;
let terminada: string;
let pendiente: string;
let dePlaya: string;
let ajena: string;

usarIpsDesde(170);
beforeAll(async () => {
  await limpiarImportaciones();
  centro = (await admin()).llamar;
  playa = (await admin('hotelA', hotelA.sedeSinRol)).llamar;
  deB = (await admin('hotelB')).llamar;
  for (const llamar of [centro, playa, deB]) await conTipo(llamar);
  terminada = await aceptada(centro, [fila('101')]);
  await entregar({ ...hotelA, carga: { importacionId: terminada } });
  pendiente = await aceptada(centro, [fila('102')]);
  dePlaya = await aceptada(playa, [fila('201')]);
  ajena = await aceptada(deB, [fila('301')]);
});
afterAll(async () => {
  await despedir();
  await limpiarImportaciones();
});

const sinCambios = async (trabajo: () => Promise<void>) => {
  const antes = await fotoTodo();
  await trabajo();
  expect(await fotoTodo()).toEqual(antes);
};

describe('la tabla con SQL directo', () => {
  it('se lee solo lo de las sedes del contexto; sin contexto o con uno mezclado, nada', async () => {
    for (const [contexto, n] of [
      [{}, 0],
      [enCentro, 2],
      [dos, 3],
      [{ ...enCentro, activa: hotelB.sedeId, sedes: [hotelB.sedeId] }, 0],
      [{ empresaId: hotelB.empresaId, activa: hotelA.sedeId }, 0],
    ] as const)
      expect(await resultadoSql(contexto, `SELECT 1 FROM ${TABLA}`)).toBe(n);
  });

  it('no se crea, mueve ni borra en otra sede, ni se cambian las columnas fijas', () =>
    sinCambios(async () => {
      const poner = `INSERT INTO ${TABLA} (empresa_id, sede_id, id, cuantas, huella, filas, creada_en)
        VALUES ($1, $2, gen_random_uuid(), 1, repeat('a', 64), '[{}]', now())`;
      for (const llave of [
        [hotelA.empresaId, hotelA.sedeSinRol],
        [hotelB.empresaId, hotelB.sedeId],
        [hotelA.empresaId, hotelB.sedeId],
      ])
        expect(await resultadoSql(dos, poner, llave)).toBe(SIN_PERMISO);
      for (const id of [dePlaya, ajena])
        for (const sql of [
          `UPDATE ${TABLA} SET estado = 'lista', creadas = 1, filas = NULL WHERE id = $1`,
          `DELETE FROM ${TABLA} WHERE id = $1`,
        ])
          expect(await resultadoSql(dos, sql, [id]), sql).toBe(0);
      for (const sql of [
        `UPDATE ${TABLA} SET sede_id = '${hotelA.sedeSinRol}'`,
        `UPDATE ${TABLA} SET empresa_id = '${hotelB.empresaId}'`,
        `UPDATE ${TABLA} SET id = gen_random_uuid()`,
        `UPDATE ${TABLA} SET huella = repeat('b', 64)`,
        `UPDATE ${TABLA} SET creada_en = now()`,
        `UPDATE ${TABLA} SET cuantas = 2`,
        `INSERT INTO ${TABLA} (estado) VALUES ('lista')`,
        `TRUNCATE ${TABLA}`,
        `ALTER TABLE ${TABLA} DISABLE ROW LEVEL SECURITY`,
      ])
        expect(await resultadoSql(dos, sql), sql).toBe(SIN_PERMISO);
    }));

  it('una terminada no se vuelve a abrir ni cambia de resultado', () =>
    sinCambios(async () => {
      for (const cambio of [
        `estado = 'pendiente', creadas = NULL, filas = '[{"numero":"999"}]'`,
        `estado = 'fallida', creadas = NULL, fallos = '[{}]'`,
        'creadas = 0',
      ]) {
        const r = await comoRol(enCentro, async (c) => {
          await c.query(`DELETE FROM ${TABLA} WHERE id = $1`, [pendiente]);
          const { rowCount } = await c.query(`UPDATE ${TABLA} SET ${cambio} WHERE id = $1`, [
            terminada,
          ]);
          throw Object.assign(new Error('deshacer'), { filas: rowCount });
        }).catch((e: { code?: string; filas?: number }) => e.code ?? e.filas);
        expect.soft([0, SIN_PERMISO], cambio).toContain(r);
      }
    }));

  it('los demás roles de la API, el despachador incluido, no la leen ni la tocan', async () => {
    for (const rol of ['gesthor_sesion', 'gesthor_worker', 'gesthor_auditoria', 'gesthor_lectura'])
      for (const sql of [
        `SELECT 1 FROM ${TABLA}`,
        `UPDATE ${TABLA} SET filas = NULL`,
        `DELETE FROM ${TABLA}`,
      ])
        expect(await resultadoSql(enCentro, sql, [], rol), `${rol}: ${sql}`).toBe(SIN_PERMISO);
  });
});

describe('eventos forjados', () => {
  it('la base pone empresa y sede al evento: nadie publica a nombre de otra', async () => {
    const poner = `INSERT INTO plataforma.outbox (empresa_id, sede_id, tipo, carga, ocurrido_en)
      VALUES ($1, $2, 'habitaciones.importacion-solicitada', $3, now())`;
    const valores = [hotelB.empresaId, hotelB.sedeId, { importacionId: ajena }];
    expect(await resultadoSql(enCentro, poner, valores)).toBe(SIN_PERMISO);
  });

  it('el evento de una sede con la carga de otra, terminada, inventada o rota no crea nada', () =>
    sinCambios(async () => {
      for (const id of [dePlaya, ajena, terminada, randomUUID()])
        await entregar({ ...hotelA, carga: { importacionId: id } });
      await entregar({
        empresaId: hotelB.empresaId,
        sedeId: hotelA.sedeId,
        carga: { importacionId: pendiente },
      });
      for (const carga of [null, {}, { importacionId: "x' OR 1=1" }, { importacionId: [ajena] }])
        await expect(entregar({ ...hotelA, carga })).rejects.toThrow();
    }));
});
