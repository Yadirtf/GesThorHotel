import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ConteoPasosPg } from '../../src/modulos/conversion/infraestructura/conteo-pasos-pg';
import { apoyoSegundoFactor } from './apoyo-segundo-factor';
import { armarSesionesPg } from './apoyo-sesiones';

/** Los conteos del armador (#83, ADR-0022) sobre PostgreSQL, con los roles de producción. */
const s = armarSesionesPg();
const { duenaInscrita } = apoyoSegundoFactor(s);
const conteo = new ConteoPasosPg(s.ejecutores.app);
type Sesion = NonNullable<Awaited<ReturnType<typeof s.autenticar.ejecutar>>>;
let operadora: Sesion;
let ajena: Sesion;

async function duena(): Promise<Sesion> {
  const { activado } = await duenaInscrita();
  const sesion = await s.autenticar.ejecutar(activado.acceso.token);
  if (!sesion) throw new Error('Sin sesión');
  return sesion;
}
const sembrar = (haceDias: number, paso: string, veces: number) =>
  s.admin.pool.query(
    `INSERT INTO plataforma.conversion_diaria (dia, paso, veces)
     VALUES ((now() AT TIME ZONE 'America/Bogota')::date - $1::int, $2, $3)`,
    [haceDias, paso, veces],
  );

beforeAll(async () => {
  [operadora, ajena] = await Promise.all([duena(), duena()]);
  await s.admin.pool.query('INSERT INTO plataforma.operadores (cuenta_id) VALUES ($1)', [
    operadora.cuentaId,
  ]);
  await s.admin.pool.query('DELETE FROM plataforma.conversion_diaria');
});
afterAll(async () => {
  await s.admin.pool.query('DELETE FROM plataforma.operadores WHERE cuenta_id = $1', [
    operadora.cuentaId,
  ]);
  await s.admin.pool.query('DELETE FROM plataforma.conversion_diaria');
  await s.cerrarConexiones();
});

describe('los conteos del armador en la base', () => {
  it('suman por día en Colombia y se leen por periodo, contando hoy', async () => {
    await sembrar(6, 'armador-abierto', 10);
    await sembrar(7, 'armador-abierto', 100);
    await sembrar(29, 'armador-precio', 5);
    await sembrar(90, 'armador-abierto', 1000);
    for (let i = 0; i < 3; i++) expect(await conteo.sumar('armador-abierto')).toBe(true);
    const ceros = { 'armador-cuenta': 0, 'armador-whatsapp': 0, 'cuenta-creada': 0 };
    expect(await conteo.totales(operadora, 7)).toEqual({
      'armador-abierto': 13,
      'armador-precio': 0,
      ...ceros,
    });
    for (const dias of [30, 90] as const) {
      expect(await conteo.totales(operadora, dias)).toEqual({
        'armador-abierto': 113,
        'armador-precio': 5,
        ...ceros,
      });
    }
  });

  it('el día cambia a la medianoche de Colombia, no a la de la base', async () => {
    const { rows } = await s.admin.pool.query<{ definicion: string; noche: string; dia: string }>(`
      SELECT pg_get_functiondef('plataforma.contar_paso(text)'::regprocedure) AS definicion,
             ((timestamptz '2026-12-24 04:59Z') AT TIME ZONE 'America/Bogota')::date::text AS noche,
             ((timestamptz '2026-12-24 05:00Z') AT TIME ZONE 'America/Bogota')::date::text AS dia`);
    expect(rows[0]).toMatchObject({ noche: '2026-12-23', dia: '2026-12-24' });
    expect(rows[0]?.definicion).toContain("(now() AT TIME ZONE 'America/Bogota')::date");
  });

  it('solo los lee la sesión de un operador', async () => {
    expect(await conteo.totales(ajena, 7)).toBe('sin-permiso');
    expect(await conteo.totales({ ...ajena, sesionId: operadora.sesionId }, 7)).toBe('sin-permiso');
  });

  it('gesthor_app no toca la tabla, ni inventa pasos o periodos', async () => {
    const intentar = (consulta: string) =>
      s.ejecutores.app.ejecutar({ cuentaId: null, empresaId: null }, (tx) => tx.execute(consulta));
    for (const consulta of [
      'SELECT * FROM plataforma.conversion_diaria',
      'DELETE FROM plataforma.conversion_diaria',
      'UPDATE plataforma.conversion_diaria SET veces = 1',
      `SELECT plataforma.contar_paso('otro')`,
      'SELECT plataforma.contar_paso(NULL)',
    ]) {
      await expect(intentar(consulta), consulta).rejects.toThrow();
    }
    await expect(conteo.totales(operadora, 8 as 7)).rejects.toThrow();
  });

  it('con la fila de hoy ocupada se va enseguida, sin contar', async () => {
    const cliente = await s.admin.pool.connect();
    try {
      await cliente.query('BEGIN');
      await cliente.query('SELECT 1 FROM plataforma.conversion_diaria FOR UPDATE');
      const antes = Date.now();
      expect(await conteo.sumar('armador-abierto')).toBe(false);
      expect(Date.now() - antes).toBeLessThan(2000);
    } finally {
      await cliente.query('ROLLBACK');
      cliente.release();
    }
    expect(await conteo.sumar('armador-abierto')).toBe(true);
  });
});
