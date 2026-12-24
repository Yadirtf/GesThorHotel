import { randomUUID } from 'node:crypto';
import { sql, type SQL } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ContextoEmpresa } from '../../../src/compartido/dominio/contexto-empresa';
import { ejecutarEnEmpresa } from '../../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { conectarComoApp, contexto, IDS } from './conexion-como-app';
import { sembrarCaja } from './sembrar-caja';
import { sembrarEmpresas, sembrarMiembro, sembrarSedes } from './semillas';

/** Aislamiento de public.turnos_caja (#97, ADR-0030) y lo que la base no le deja hacer ni a la propia API. */
const app = conectarComoApp();
let [ana, bea]: ContextoEmpresa[] = [];
const como = (usuarioId: string, ctx: ContextoEmpresa) => ({ ...ctx, usuarioId });
const enA = contexto(IDS.empresaA, IDS.sedeA1);
const correr = async (ctx: ContextoEmpresa, consulta: SQL) =>
  (await ejecutarEnEmpresa(app, ctx, (tx) => tx.execute(consulta))).rowCount;
const abrir = (id: string, empresa: string = IDS.empresaA, sede: string = IDS.sedeA1) =>
  sql`INSERT INTO turnos_caja (empresa_id, sede_id, id, base) VALUES (${empresa}, ${sede}, ${id}, 5000)`;
const cerrar = (id: string) =>
  sql`UPDATE turnos_caja SET cerrado_por = abierto_por WHERE id = ${id}`;
const ver = (id: string) => sql`SELECT 1 FROM turnos_caja WHERE id = ${id}`;
const contar = (id: string, medios: readonly string[]) =>
  sql`INSERT INTO arqueos_caja (empresa_id, sede_id, turno_id, medio, esperado, contado)
      SELECT ${IDS.empresaA}, ${IDS.sedeA1}, ${id}, m, 0, 0
        FROM unnest(${`{${medios.join(',')}}`}::text[]) AS m`;
const MEDIOS = ['efectivo', 'tarjeta', 'nequi', 'transferencia'];
const falla = (code: string) => ({ cause: { code } });

beforeAll(async () => {
  await sembrarEmpresas();
  await sembrarSedes();
  ana = como(await sembrarMiembro(IDS.empresaA), enA);
  bea = como(await sembrarMiembro(IDS.empresaA), enA);
});
afterAll(() => app.pool.end());

describe('aislamiento de las cajas', () => {
  it('la ve su sede y nadie más: ni otra sede, ni otra empresa, ni sin contexto', async () => {
    const id = await sembrarCaja(IDS.empresaA, IDS.sedeA1);
    const quienes = [
      enA,
      contexto(IDS.empresaA, IDS.sedeA1, [IDS.sedeA1, IDS.sedeA2]),
      contexto(IDS.empresaA, IDS.sedeA2),
      contexto(IDS.empresaB, IDS.sedeB1),
    ];
    expect(await Promise.all(quienes.map((q) => correr(q, ver(id))))).toEqual([1, 1, 0, 0]);
    expect((await app.pool.query('SELECT 1 FROM turnos_caja')).rows).toEqual([]);
  });

  it('nadie abre en otra empresa ni fuera de la sede activa', async () => {
    const enB = contexto(IDS.empresaB, IDS.sedeB1);
    await expect(correr(enB, abrir(randomUUID()))).rejects.toMatchObject(falla('42501'));
    const dueno = { ...ana!, sedesPermitidas: [IDS.sedeA1, IDS.sedeA2] };
    const enA2 = abrir(randomUUID(), IDS.empresaA, IDS.sedeA2);
    await expect(correr(dueno, enA2)).rejects.toMatchObject(falla('42501'));
  });

  it('otra sede u otra empresa no la cierra, aunque la vea', async () => {
    const id = await sembrarCaja(IDS.empresaA, IDS.sedeA1);
    await correr(ana!, contar(id, MEDIOS));
    const viendoLasDos = contexto(IDS.empresaA, IDS.sedeA2, [IDS.sedeA1, IDS.sedeA2]);
    expect(await correr(viendoLasDos, cerrar(id))).toBe(0);
    expect(await correr(contexto(IDS.empresaB, IDS.sedeB1), cerrar(id))).toBe(0);
    expect(await correr(ana!, cerrar(id))).toBe(1);
  });
});

describe('lo que la base no deja hacer', () => {
  it('abrir a nombre de otro, con otra hora, ya cerrada, o borrarla', async () => {
    const id = randomUUID();
    const llave = sql`${IDS.empresaA}, ${IDS.sedeA1}, ${id}, 0`;
    for (const consulta of [
      sql`INSERT INTO turnos_caja (empresa_id, sede_id, id, base, abierto_por) VALUES (${llave}, ${bea!.usuarioId})`,
      sql`INSERT INTO turnos_caja (empresa_id, sede_id, id, base, abierto_en) VALUES (${llave}, now())`,
      sql`INSERT INTO turnos_caja (empresa_id, sede_id, id, base, cerrado_en) VALUES (${llave}, now())`,
      sql`UPDATE turnos_caja SET base = 1`,
      sql`UPDATE turnos_caja SET cerrado_en = NULL`,
      sql`DELETE FROM turnos_caja`,
      sql`UPDATE arqueos_caja SET contado = 1`,
    ])
      await expect(correr(ana!, consulta)).rejects.toMatchObject(falla('42501'));
  });

  it('cerrar sin contar los cuatro medios, dos veces, o a nombre de otro', async () => {
    const id = randomUUID();
    await correr(ana!, abrir(id));
    await expect(correr(ana!, abrir(randomUUID()))).rejects.toMatchObject(falla('23505'));
    await expect(correr(ana!, cerrar(id))).rejects.toMatchObject(falla('23514'));
    await correr(ana!, contar(id, MEDIOS.slice(1)));
    await expect(correr(ana!, cerrar(id))).rejects.toMatchObject(falla('23514'));
    await correr(ana!, contar(id, ['efectivo']));
    // La API manda a quién la abrió; la base pone a quien de verdad la cierra.
    expect(await correr(bea!, cerrar(id))).toBe(1);
    expect(await correr(ana!, cerrar(id))).toBe(0);
    const { rows } = await ejecutarEnEmpresa(app, enA, (tx) =>
      tx.execute(sql`SELECT abierto_por, cerrado_por, cerrado_en >= abierto_en AS despues
                       FROM turnos_caja WHERE id = ${id}`),
    );
    expect(rows).toEqual([
      { abierto_por: ana!.usuarioId, cerrado_por: bea!.usuarioId, despues: true },
    ]);
    await expect(correr(ana!, contar(id, ['efectivo']))).rejects.toMatchObject(falla('23505'));
  });

  it.each([
    ['efectivo', '10', '5', null],
    ['efectivo', '5', '5', 'otro-turno'],
    ['efectivo', '10', '5', 'por-confirmar'],
    ['efectivo', '5', '10', 'gasto-o-retiro'],
    ['nequi', '5', '10', 'por-confirmar'],
    ['nequi', '10', '5', 'cambio-mal-dado'],
    ['nequi', '10', '5', 'porque sí'],
    ['efectivo', '-5', '-5', null],
    ['nequi', '5.5', '5.5', null],
    ['nequi', 'NaN', 'NaN', null],
    ['cheque', '5', '5', null],
  ])('un conteo imposible: %s, %s, %s, %s', async (medio, esperado, contado, motivo) => {
    const id = await sembrarCaja(IDS.empresaA, IDS.sedeA1);
    const mal = sql`INSERT INTO arqueos_caja (empresa_id, sede_id, turno_id, medio, esperado, contado, motivo)
      VALUES (${IDS.empresaA}, ${IDS.sedeA1}, ${id}, ${medio}, ${esperado}, ${contado}, ${motivo})`;
    await expect(correr(ana!, mal)).rejects.toMatchObject(falla('23514'));
  });
});
