import { randomUUID } from 'node:crypto';
import { sql, type SQL } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ContextoEmpresa } from '../../../src/compartido/dominio/contexto-empresa';
import { ejecutarEnEmpresa } from '../../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { conectarComoApp, contexto, IDS } from './conexion-como-app';
import { sembrarCompania } from './semillas-convenios';
import { sembrarEmpresas, sembrarMiembro, sembrarReserva, sembrarSedes } from './semillas';

/** Aislamiento de public.pagos_compania (#101, ADR-0034) y lo que la base no le deja hacer ni a la propia API. */
const app = conectarComoApp();
const enA = contexto(IDS.empresaA, IDS.sedeA1);
const lasDos = contexto(IDS.empresaA, IDS.sedeA2, [IDS.sedeA1, IDS.sedeA2]);
const enB = contexto(IDS.empresaB, IDS.sedeB1);
const falla = (code: string) => ({ cause: { code } });
let [ana, compania]: [ContextoEmpresa, string] = [enA, ''];
const correr = async (ctx: ContextoEmpresa, consulta: SQL) =>
  (await ejecutarEnEmpresa(app, ctx, (tx) => tx.execute(consulta))).rowCount;
interface Pago {
  readonly id?: string;
  readonly monto?: string;
  readonly medio?: string | null;
  readonly retencion?: string | null;
  readonly anulaId?: string | null;
  readonly motivo?: string | null;
}
const anotar = ({
  id = randomUUID(),
  monto = '1000',
  medio = 'efectivo',
  retencion = null,
  anulaId = null,
  motivo = null,
}: Pago = {}) =>
  sql`INSERT INTO pagos_compania (empresa_id, sede_id, id, compania_id, monto, medio, retencion, anula_id, motivo)
      VALUES (${IDS.empresaA}, ${IDS.sedeA1}, ${id}, ${compania}, ${monto}, ${medio}, ${retencion}, ${anulaId}, ${motivo})`;
const ver = (id: string) => sql`SELECT 1 FROM pagos_compania WHERE id = ${id}`;

/** Una empresa que debe $ 5.000 en la primera sede, y alguien con su caja abierta ahí. */
beforeAll(async () => {
  await sembrarEmpresas();
  await sembrarSedes();
  ana = { ...enA, usuarioId: await sembrarMiembro(IDS.empresaA) };
  compania = await sembrarCompania(IDS.empresaA);
  const reserva = await sembrarReserva(IDS.empresaA, IDS.sedeA1);
  await correr(
    ana,
    sql`INSERT INTO traslados_folio (empresa_id, sede_id, id, reserva_id, cuenta, compania_id, monto, plazo_dias)
        VALUES (${IDS.empresaA}, ${IDS.sedeA1}, ${randomUUID()}, ${reserva}, 1, ${compania}, 5000, 30)`,
  );
  await correr(
    ana,
    sql`INSERT INTO turnos_caja (empresa_id, sede_id, id, base)
        VALUES (${IDS.empresaA}, ${IDS.sedeA1}, ${randomUUID()}, 0)`,
  );
});
afterAll(() => app.pool.end());

describe('aislamiento de lo que pagan las empresas', () => {
  it('lo ve su sede y nadie más, tampoco sumado en la vista', async () => {
    const id = randomUUID();
    await correr(ana, anotar({ id }));
    const quienes = [enA, lasDos, contexto(IDS.empresaA, IDS.sedeA2), enB];
    expect(await Promise.all(quienes.map((q) => correr(q, ver(id))))).toEqual([1, 1, 0, 0]);
    const suma = sql`SELECT 1 FROM deudas_compania WHERE compania_id = ${compania}`;
    expect(await Promise.all(quienes.map((q) => correr(q, suma)))).toEqual([2, 2, 0, 0]);
    expect((await app.pool.query('SELECT 1 FROM pagos_compania')).rows).toEqual([]);
    expect((await app.pool.query('SELECT 1 FROM deudas_compania')).rows).toEqual([]);
  });

  it('nadie lo anota desde otra empresa ni fuera de la sede activa', async () => {
    const retuvo = anotar({ medio: null, retencion: 'reteica' });
    for (const ctx of [enB, { ...lasDos, usuarioId: ana.usuarioId }])
      await expect(correr(ctx, retuvo)).rejects.toMatchObject(falla('42501'));
  });
});

describe('lo que la base no deja hacer', () => {
  it('escoger la caja, la hora o el autor; cambiarlo o borrarlo', async () => {
    const llave = sql`${IDS.empresaA}, ${IDS.sedeA1}, ${randomUUID()}, ${compania}, 1, 'nequi'`;
    const columnas = sql`empresa_id, sede_id, id, compania_id, monto, medio`;
    for (const consulta of [
      sql`INSERT INTO pagos_compania (${columnas}, turno_id) VALUES (${llave}, ${randomUUID()})`,
      sql`INSERT INTO pagos_compania (${columnas}, registrado_por) VALUES (${llave}, ${randomUUID()})`,
      sql`INSERT INTO pagos_compania (${columnas}, registrado_en) VALUES (${llave}, now())`,
      sql`UPDATE pagos_compania SET monto = 1`,
      sql`DELETE FROM pagos_compania`,
    ])
      await expect(correr(ana, consulta)).rejects.toMatchObject(falla('42501'));
  });

  it('recibir dinero sin su caja abierta; retener sí se puede', async () => {
    const bea = { ...enA, usuarioId: await sembrarMiembro(IDS.empresaA) };
    await expect(correr(bea, anotar())).rejects.toMatchObject(falla('23503'));
    expect(await correr(bea, anotar({ monto: '1', medio: null, retencion: 'reteiva' }))).toBe(1);
  });

  it('dejar a la empresa con saldo a favor, por mucho que se intente', async () => {
    await expect(correr(ana, anotar({ monto: '5000' }))).rejects.toMatchObject({
      cause: { code: '23503', constraint: 'companias_saldo_a_favor' },
    });
  });

  it.each<[string, Pago]>([
    ['sin decir cómo', { medio: null }],
    ['las dos cosas', { retencion: 'reteica' }],
    ['otro medio', { medio: 'cheque' }],
    ['otro impuesto', { medio: null, retencion: 'iva' }],
    ['con centavos', { monto: '1.5' }],
    ['negativo sin anular', { monto: '-1' }],
    ['NaN', { monto: 'NaN' }],
    ['anula algo que no existe', { monto: '-1', anulaId: randomUUID(), motivo: 'repetido' }],
  ])('uno imposible: %s', async (_que, pago) => {
    await expect(correr(ana, anotar(pago))).rejects.toMatchObject(falla('23514'));
  });

  it('anularlo dos veces; y el inverso copia por dónde entró', async () => {
    const id = randomUUID();
    await correr(ana, anotar({ id, monto: '7', medio: 'nequi' }));
    const inverso = { monto: '-7', anulaId: id, motivo: 'medio-equivocado', medio: 'efectivo' };
    expect(await correr(ana, anotar(inverso))).toBe(1);
    await expect(correr(ana, anotar(inverso))).rejects.toMatchObject(falla('23505'));
    const iguales = sql`SELECT 1 FROM pagos_compania a JOIN pagos_compania o ON o.id = a.anula_id
      WHERE o.id = ${id} AND a.medio = 'nequi' AND a.turno_id = o.turno_id`;
    expect(await correr(ana, iguales)).toBe(1);
  });
});
