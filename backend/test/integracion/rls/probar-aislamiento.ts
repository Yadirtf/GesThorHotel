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
  /**
   * Columnas obligatorias además de empresa_id y sede_id, con valores válidos. Una función sirve cuando
   * cada fila necesita valores propios (p. ej. una cuenta distinta por un índice único).
   */
  readonly columnas?:
    | Readonly<Record<string, unknown>>
    | ((empresaId: string, sedeId: string) => Promise<Record<string, unknown>>);
  /** true si gesthor_app no tiene DELETE: la fila se desactiva, nunca se borra. */
  readonly sinBorrar?: boolean;
  /** true si gesthor_app tampoco tiene UPDATE. */
  readonly sinCambiar?: boolean;
  /** Columna que identifica la fila en estas pruebas, si la tabla no tiene `id`. */
  readonly columnaId?: string;
  /** Columna que gesthor_app puede actualizar, para probar que otra empresa no la cambia. */
  readonly columnaEditable?: string;
  /**
   * Archivo con la prueba de aislamiento propia de una tabla que esta plantilla no puede cubrir (p. ej.
   * una fila por empresa). aislamiento.test.ts la salta; la prueba propia cubre los mismos casos.
   */
  readonly pruebaPropia?: string;
}

/**
 * Prueba obligatoria por tabla de negocio (ADR-0005, sección 6): otra empresa no puede leer, insertar,
 * actualizar ni borrar; sin contexto no se ve nada; y en tablas de sede, una sede no ve las demás.
 */
export function probarAislamiento({
  tabla,
  conSede,
  columnas = {},
  columnaEditable = 'empresa_id',
  sinBorrar = false,
  sinCambiar = false,
  columnaId = 'id',
}: TablaAislada): void {
  const app = conectarComoApp();
  afterAll(() => app.pool.end());

  const t = sql.identifier(tabla);
  const llave = sql.identifier(columnaId);
  const editable = sql.identifier(columnaEditable);
  const enA = contexto(IDS.empresaA, IDS.sedeA1);
  const enA2 = contexto(IDS.empresaA, IDS.sedeA2, [IDS.sedeA2]);
  const duenoA = contexto(IDS.empresaA, IDS.sedeA1, [IDS.sedeA1, IDS.sedeA2]);
  const enB = contexto(IDS.empresaB, IDS.sedeB1);

  const insertar = async (empresa: string, sede: string): Promise<SQL> => {
    const propias = typeof columnas === 'function' ? await columnas(empresa, sede) : columnas;
    const valores: Record<string, unknown> = { empresa_id: empresa, ...propias };
    if (conSede) valores.sede_id = sede;
    const nombres = sql.join(
      Object.keys(valores).map((c) => sql.identifier(c)),
      sql`, `,
    );
    const datos = sql.join(
      Object.values(valores).map((v) => sql`${v}`),
      sql`, `,
    );
    return sql`INSERT INTO ${t} (${nombres}) VALUES (${datos}) RETURNING ${llave} AS id`;
  };
  const crear = (ctx: typeof enA, sede: string) =>
    ejecutarEnEmpresa(app, ctx, async (tx: Transaccion) => {
      const { rows } = await tx.execute<{ id: string }>(await insertar(ctx.empresaId, sede));
      return rows[0]!.id;
    });
  const contar = (ctx: typeof enA, id: string) =>
    ejecutarEnEmpresa(app, ctx, async (tx) => {
      const { rows } = await tx.execute<{ n: number }>(
        sql`SELECT count(*)::int AS n FROM ${t} WHERE ${llave} = ${id}`,
      );
      return rows[0]!.n;
    });
  const afectar = (ctx: typeof enA, consulta: SQL) =>
    ejecutarEnEmpresa(app, ctx, async (tx) => (await tx.execute(consulta)).rowCount);

  /** Sin el permiso sobre la tabla, la base rechaza antes de mirar filas. */
  const sinEfecto = async (intento: Promise<number | null>, sinPermiso: boolean) => {
    if (sinPermiso) await expect(intento).rejects.toMatchObject({ cause: { code: '42501' } });
    else expect(await intento).toBe(0);
  };

  describe(`aislamiento de ${tabla}`, () => {
    it('la empresa dueña ve su fila y otra empresa no', async () => {
      const id = await crear(enA, IDS.sedeA1);
      expect(await contar(enA, id)).toBe(1);
      expect(await contar(enB, id)).toBe(0);
    });

    it('otra empresa no puede actualizar ni borrar filas ajenas', async () => {
      const id = await crear(enA, IDS.sedeA1);
      const cambiar = sql`UPDATE ${t} SET ${editable} = ${editable} WHERE ${llave} = ${id}`;
      await sinEfecto(afectar(enB, cambiar), sinCambiar);
      await sinEfecto(afectar(enB, sql`DELETE FROM ${t} WHERE ${llave} = ${id}`), sinBorrar);
      expect(await contar(enA, id)).toBe(1);
    });

    it('nadie inserta ni mueve filas a nombre de otra empresa', async () => {
      const ajena = ejecutarEnEmpresa(app, enB, async (tx) =>
        tx.execute(await insertar(IDS.empresaA, IDS.sedeA1)),
      );
      await expect(ajena).rejects.toMatchObject({ cause: { code: '42501' } });
      const id = await crear(enA, IDS.sedeA1);
      const mover = sql`UPDATE ${t} SET empresa_id = ${IDS.empresaB} WHERE ${llave} = ${id}`;
      await expect(afectar(enA, mover)).rejects.toMatchObject({ cause: { code: '42501' } });
    });

    it('sin contexto no se ve ni se escribe nada', async () => {
      const id = await crear(enA, IDS.sedeA1);
      const { rows } = await app.pool.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM "${tabla}" WHERE "${columnaId}" = $1`,
        [id],
      );
      expect(rows[0]!.n).toBe(0);
      const sinContexto = await insertar(IDS.empresaA, IDS.sedeA1);
      await expect(app.db.execute(sinContexto)).rejects.toMatchObject({
        cause: { code: '42501' },
      });
    });

    it('en solo lectura la base rechaza escribir', async () => {
      const lectura = contexto(IDS.empresaA, IDS.sedeA1, [IDS.sedeA1], true);
      const intento = ejecutarEnEmpresa(app, lectura, async (tx) =>
        tx.execute(await insertar(IDS.empresaA, IDS.sedeA1)),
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
      const otraSede = ejecutarEnEmpresa(app, duenoA, async (tx) =>
        tx.execute(await insertar(IDS.empresaA, IDS.sedeA2)),
      );
      await expect(otraSede).rejects.toMatchObject({ cause: { code: '42501' } });
    });

    it('con varias sedes permitidas, no se cambia, se borra ni se trae una fila de otra (#187)', async () => {
      const enSedeA2 = contexto(IDS.empresaA, IDS.sedeA2, [IDS.sedeA1, IDS.sedeA2]);
      const id = await crear(enSedeA2, IDS.sedeA2);
      expect(await contar(duenoA, id)).toBe(1);
      const cambiar = sql`UPDATE ${t} SET ${editable} = ${editable} WHERE ${llave} = ${id}`;
      await sinEfecto(afectar(duenoA, cambiar), sinCambiar);
      await sinEfecto(afectar(duenoA, sql`DELETE FROM ${t} WHERE ${llave} = ${id}`), sinBorrar);
      // Sin permiso sobre la columna (42501) o sin alcanzar la fila (0): nunca la mueve.
      const traer = afectar(
        duenoA,
        sql`UPDATE ${t} SET sede_id = ${IDS.sedeA1} WHERE ${llave} = ${id}`,
      ).catch((e: { cause?: { code?: string } }) => e.cause?.code);
      expect([0, '42501']).toContain(await traer);
      // La fila sigue en su sede, y desde ella sí se cambia.
      if (!sinCambiar) expect(await afectar(enA2, cambiar)).toBe(1);
    });
  });
}
