import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { resultadoSql } from './apoyo-disponibilidad';
import { consultar } from './apoyo-habitaciones';
import { como, restaurarHoteles } from './apoyo-sedes';
import { fotoTarifas, type TarifaSembrada, tipoNuevo } from './apoyo-tarifas';
import { sembrarPorPersonas } from './apoyo-tarifas-personas';
import { usarIpsDesde } from './cliente';

/** Con las credenciales de la API robadas (#194): la base no guarda precios por personas imposibles. */
const { hotelA, hotelB } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
const enCentro = { empresaId, activa: centro };
const TABLAS = ['tarifas_base', 'precios_temporada'] as const;
const SIN_PERMISO = '42501';
const IMPOSIBLE = '23514';
const NO_CABE = '22003';
let mia: TarifaSembrada;
let vecina: TarifaSembrada;
let ajena: TarifaSembrada;
let sinPrecio: string;

usarIpsDesde(138);
beforeAll(async () => {
  await restaurarHoteles();
  const dueno = await como('dueno');
  mia = await sembrarPorPersonas(dueno);
  sinPrecio = await tipoNuevo(dueno);
  vecina = await sembrarPorPersonas(await como('dueno', 'hotelA', playa));
  ajena = await sembrarPorPersonas(await como('dueno', 'hotelB'));
});
afterAll(restaurarHoteles);

async function intacta(trabajo: () => Promise<void>): Promise<void> {
  const fotos = async () => [await fotoTarifas(empresaId), await fotoTarifas(hotelB.empresaId)];
  const antes = await fotos();
  await trabajo();
  expect(await fotos()).toEqual(antes);
}

/** precio, precio_una, personas_incluidas, precio_adicional → código. */
type Fila = readonly [string, string | null, string | null, string | null, string];
const IMPOSIBLES: readonly Fila[] = [
  ...['120000', '120001', '999', '0', '-1', '90000.50', 'NaN'].map((una): Fila => [
    '120000',
    una,
    null,
    null,
    IMPOSIBLE,
  ]),
  ['120000', '90000', '1', '40000', IMPOSIBLE],
  ['120000', null, '2', null, IMPOSIBLE],
  ['120000', null, null, '40000', IMPOSIBLE],
  ['120000', '90000', '2', null, IMPOSIBLE],
  ...['0', '-1', '20', '32767'].map((n): Fila => ['120000', null, n, '40000', IMPOSIBLE]),
  ['120000', null, '32768', '40000', NO_CABE],
  ...['0', '999', '-40000', '40000.01', '100000001', 'NaN'].map((extra): Fila => [
    '120000',
    null,
    '2',
    extra,
    IMPOSIBLE,
  ]),
  ['120000', null, '2', '1e17', NO_CABE],
  ['NaN', '90000', null, null, IMPOSIBLE],
];

describe('por personas: estados imposibles', () => {
  it('ni al insertar ni al cambiar, en las dos tablas', () =>
    intacta(async () => {
      for (const [precio, una, incluidas, extra, codigo] of IMPOSIBLES) {
        const valores = [precio, una, incluidas, extra];
        const muestra = JSON.stringify(valores);
        for (const tabla of TABLAS) {
          const cambiar = `UPDATE public.${tabla} SET precio = $1, precio_una = $2,
            personas_incluidas = $3, precio_adicional = $4 WHERE tipo_id = $5`;
          const r = await resultadoSql(enCentro, cambiar, [...valores, mia.tipoId]);
          expect(r, `${tabla} ${muestra}`).toBe(codigo);
        }
        const base = `INSERT INTO public.tarifas_base (precio, precio_una, personas_incluidas,
          precio_adicional, empresa_id, sede_id, tipo_id) VALUES ($1, $2, $3, $4, $5, $6, $7)`;
        const llave = [empresaId, centro, sinPrecio];
        expect(await resultadoSql(enCentro, base, [...valores, ...llave]), muestra).toBe(codigo);
        const deTemporada = `INSERT INTO public.precios_temporada (precio, precio_una,
          personas_incluidas, precio_adicional, empresa_id, sede_id, tipo_id, temporada_id)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`;
        const conTemporada = [...valores, ...llave, mia.temporadaId];
        expect(await resultadoSql(enCentro, deTemporada, conTemporada), muestra).toBe(codigo);
      }
    }));

  it('tampoco cambiando una sola columna de un esquema válido', () =>
    intacta(async () => {
      for (const tabla of TABLAS) {
        for (const cambio of [
          'precio = 90000',
          'precio = 1000',
          'personas_incluidas = 1',
          'personas_incluidas = NULL',
          'precio_adicional = NULL',
          'precio_una = precio',
        ]) {
          const sql = `UPDATE public.${tabla} SET ${cambio} WHERE tipo_id = $1`;
          expect(await resultadoSql(enCentro, sql, [mia.tipoId]), sql).toBe(IMPOSIBLE);
        }
      }
    }));

  it('las restricciones están validadas también para lo que ya existía', async () => {
    const filas = await consultar<{ conname: string; convalidated: boolean }>(
      `SELECT conname, convalidated FROM pg_constraint WHERE conname = ANY($1) ORDER BY conname`,
      [TABLAS.flatMap((t) => [`${t}_precio_una`, `${t}_adicional`])],
    );
    expect(filas).toHaveLength(4);
    expect(filas.every((f) => f.convalidated)).toBe(true);
  });
});

describe('por personas: permisos y aislamiento de las columnas', () => {
  it('la app solo cambia las cuatro columnas de precio; los demás roles, ninguna', async () => {
    const filas = await consultar<{ rol: string; tabla: string; columnas: string[] }>(
      `SELECT r.rol, t.tabla, array_agg(a.attname::text ORDER BY a.attname) AS columnas
         FROM unnest($1::text[]) r(rol) CROSS JOIN unnest($2::text[]) t(tabla)
         JOIN pg_attribute a ON a.attrelid = ('public.' || t.tabla)::regclass
          AND a.attnum > 0 AND NOT a.attisdropped
        WHERE has_column_privilege(r.rol, a.attrelid, a.attnum, 'UPDATE')
        GROUP BY 1, 2 ORDER BY 2`,
      [['gesthor_app', 'gesthor_worker', 'gesthor_lectura', 'gesthor_sesion'], TABLAS],
    );
    const columnas = ['personas_incluidas', 'precio', 'precio_adicional', 'precio_una'];
    expect(filas).toEqual(
      ['precios_temporada', 'tarifas_base'].map((tabla) => ({
        rol: 'gesthor_app',
        tabla,
        columnas,
      })),
    );
  });

  it('otros roles, cambiar llaves o quitar las restricciones: sin permiso', () =>
    intacta(async () => {
      for (const tabla of TABLAS) {
        const poner = `UPDATE public.${tabla} SET precio_una = 1000`;
        for (const rol of ['gesthor_worker', 'gesthor_lectura', 'gesthor_sesion']) {
          expect(await resultadoSql(enCentro, poner, [], rol), `${rol} ${tabla}`).toBe(SIN_PERMISO);
        }
        for (const sql of [
          `UPDATE public.${tabla} SET precio_una = 1000, sede_id = sede_id`,
          `UPDATE public.${tabla} SET precio_una = 1000, tipo_id = tipo_id`,
          `ALTER TABLE public.${tabla} DROP CONSTRAINT ${tabla}_precio_una`,
          `ALTER TABLE public.${tabla} DISABLE ROW LEVEL SECURITY`,
          `TRUNCATE public.${tabla}`,
        ]) {
          expect(await resultadoSql(enCentro, sql), sql).toBe(SIN_PERMISO);
        }
      }
      expect(await resultadoSql(enCentro, 'DELETE FROM public.tarifas_base')).toBe(SIN_PERMISO);
    }));

  it('desde otra sede, otra empresa o sin contexto: ninguna fila', () =>
    intacta(async () => {
      const ambas = { ...enCentro, sedes: [centro, playa] };
      for (const tabla of TABLAS) {
        const sql = `UPDATE public.${tabla} SET precio_una = 1000 WHERE tipo_id = $1`;
        for (const [contexto, tipoId] of [
          [ambas, vecina.tipoId],
          [enCentro, vecina.tipoId],
          [enCentro, ajena.tipoId],
          [{ empresaId, activa: hotelB.sedeId }, ajena.tipoId],
          [{}, mia.tipoId],
          [{ empresaId: hotelB.empresaId, activa: centro }, mia.tipoId],
        ] as const) {
          expect(await resultadoSql(contexto, sql, [tipoId]), JSON.stringify(contexto)).toBe(0);
        }
      }
      const colar = `INSERT INTO public.tarifas_base (empresa_id, sede_id, tipo_id, precio, precio_una)
                     VALUES ($1, $2, $3, 120000, 90000)
                     ON CONFLICT (empresa_id, sede_id, tipo_id) DO UPDATE SET precio_una = 1000`;
      const deB = [hotelB.empresaId, hotelB.sedeId, ajena.tipoId];
      for (const llave of [deB, [empresaId, playa, vecina.tipoId]]) {
        expect(await resultadoSql(ambas, colar, llave)).toBe(SIN_PERMISO);
      }
    }));
});
