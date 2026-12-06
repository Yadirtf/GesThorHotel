import { sql, type SQL } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { ejecutarEnEmpresa } from '../../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import type { Transaccion } from '../../../src/compartido/infraestructura/base-datos/transaccion';
import { conectarComoApp, contexto, IDS } from './conexion-como-app';

export interface TablaAislada {
  /** Nombre de la tabla en el esquema public. */
  readonly tabla: string;
  /** true si la tabla es de sede (tiene sede_id). */
  readonly conSede: boolean;
  /** Columnas obligatorias además de empresa_id y sede_id, con valores válidos. */
  readonly columnas?: Readonly<Record<string, unknown>>;
}

/**
 * Prueba obligatoria por tabla de negocio (ADR-0005, sección 6): otra empresa no puede leer, insertar,
 * actualizar ni borrar; sin contexto no se ve nada; y en tablas de sede, una sede no ve las demás.
 */
export function probarAislamiento({ tabla, conSede, columnas = {} }: TablaAislada): void {
  const app = conectarComoApp();
  afterAll(() => app.pool.end());

  const t = sql.identifier(tabla);
  const enA = contexto(IDS.empresaA, IDS.sedeA1);
  const enA2 = contexto(IDS.empresaA, IDS.sedeA2, [IDS.sedeA2]);
  const duenoA = contexto(IDS.empresaA, IDS.sedeA1, [IDS.sedeA1, IDS.sedeA2]);
  const enB = contexto(IDS.empresaB, IDS.sedeB1);

  const insertar = (empresa: string, sede: string): SQL => {
    const valores: Record<string, unknown> = { empresa_id: empresa, ...columnas };
    if (conSede) valores.sede_id = sede;
    const nombres = sql.join(
      Object.keys(valores).map((c) => sql.identifier(c)),
      sql`, `,
    );
    const datos = sql.join(
      Object.values(valores).map((v) => sql`${v}`),
      sql`, `,
    );
    return sql`INSERT INTO ${t} (${nombres}) VALUES (${datos}) RETURNING id`;
  };
  const crear = (ctx: typeof enA, sede: string) =>
    ejecutarEnEmpresa(app, ctx, async (tx: Transaccion) => {
      const { rows } = await tx.execute<{ id: string }>(insertar(ctx.empresaId, sede));
      return rows[0]!.id;
    });
  const contar = (ctx: typeof enA, id: string) =>
    ejecutarEnEmpresa(app, ctx, async (tx) => {
      const { rows } = await tx.execute<{ n: number }>(
        sql`SELECT count(*)::int AS n FROM ${t} WHERE id = ${id}`,
      );
      return rows[0]!.n;
    });
  const afectar = (ctx: typeof enA, consulta: SQL) =>
    ejecutarEnEmpresa(app, ctx, async (tx) => (await tx.execute(consulta)).rowCount);

  describe(`aislamiento de ${tabla}`, () => {
    it('la empresa dueña ve su fila y otra empresa no', async () => {
      const id = await crear(enA, IDS.sedeA1);
      expect(await contar(enA, id)).toBe(1);
      expect(await contar(enB, id)).toBe(0);
    });

    it('otra empresa no puede actualizar ni borrar filas ajenas', async () => {
      const id = await crear(enA, IDS.sedeA1);
      expect(
        await afectar(enB, sql`UPDATE ${t} SET empresa_id = empresa_id WHERE id = ${id}`),
      ).toBe(0);
      expect(await afectar(enB, sql`DELETE FROM ${t} WHERE id = ${id}`)).toBe(0);
      expect(await contar(enA, id)).toBe(1);
    });

    it('nadie inserta ni mueve filas a nombre de otra empresa', async () => {
      const ajena = ejecutarEnEmpresa(app, enB, (tx) =>
        tx.execute(insertar(IDS.empresaA, IDS.sedeA1)),
      );
      await expect(ajena).rejects.toMatchObject({ cause: { code: '42501' } });
      const id = await crear(enA, IDS.sedeA1);
      const mover = sql`UPDATE ${t} SET empresa_id = ${IDS.empresaB} WHERE id = ${id}`;
      await expect(afectar(enA, mover)).rejects.toMatchObject({ cause: { code: '42501' } });
    });

    it('sin contexto no se ve ni se escribe nada', async () => {
      const id = await crear(enA, IDS.sedeA1);
      const { rows } = await app.pool.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM "${tabla}" WHERE id = $1`,
        [id],
      );
      expect(rows[0]!.n).toBe(0);
      await expect(app.db.execute(insertar(IDS.empresaA, IDS.sedeA1))).rejects.toMatchObject({
        cause: { code: '42501' },
      });
    });

    it('en solo lectura la base rechaza escribir', async () => {
      const lectura = contexto(IDS.empresaA, IDS.sedeA1, [IDS.sedeA1], true);
      const intento = ejecutarEnEmpresa(app, lectura, (tx) =>
        tx.execute(insertar(IDS.empresaA, IDS.sedeA1)),
      );
      await expect(intento).rejects.toMatchObject({ cause: { code: '25006' } });
    });

    if (!conSede) return;

    it('una sede no ve las filas de otra sede, pero el dueño ve ambas', async () => {
      const id = await crear(enA, IDS.sedeA1);
      expect(await contar(enA2, id)).toBe(0);
      expect(await contar(duenoA, id)).toBe(1);
    });

    it('solo se escribe en la sede activa, aunque se vean varias', async () => {
      const otraSede = ejecutarEnEmpresa(app, duenoA, (tx) =>
        tx.execute(insertar(IDS.empresaA, IDS.sedeA2)),
      );
      await expect(otraSede).rejects.toMatchObject({ cause: { code: '42501' } });
    });
  });
}
