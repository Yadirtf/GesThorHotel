import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { conMovimientos } from './apoyo-anular';
import { comoRol, resultadoSql } from './apoyo-disponibilidad';
import { desdeHoy, limpiarFolios, sinAnotar } from './apoyo-folios';
import { consultar } from './apoyo-habitaciones';
import { despedir, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Con las credenciales de la API robadas (#87): la base solo deja agregar el inverso exacto, una vez. */
const { hotelA, hotelB } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
const enCentro = { empresaId, activa: centro };
const enLasDos = { ...enCentro, sedes: [centro, playa] };
const [SIN_PERMISO, SIN_LLAVE, REPETIDO, NO_ES] = ['42501', '23503', '23505', '23514'];
type Cuenta = Awaited<ReturnType<typeof conMovimientos>> & { readonly id: string };
let [mia, otra, vecina, ajena] = [] as unknown as Cuenta[] as [Cuenta, Cuenta, Cuenta, Cuenta];

usarIpsDesde(6400);
beforeAll(async () => {
  await limpiarFolios();
  const conCuenta = async (hotel: 'hotelA' | 'hotelB' = 'hotelA', sede?: string) => {
    const { tipoId } = await enVenta(await como('dueno', hotel, sede), 1);
    const { llamar } = (await recepcionistas(1, hotel, sede))[0]!;
    const id = await desdeHoy(llamar, tipoId);
    return { id, ...(await conMovimientos(llamar, id)) };
  };
  [mia, otra] = [await conCuenta(), await conCuenta()];
  [vecina, ajena] = [await conCuenta('hotelA', playa), await conCuenta('hotelB')];
});
afterAll(async () => {
  await despedir();
  await limpiarFolios();
});

const INSERTAR = `INSERT INTO public.movimientos_folio
  (empresa_id, sede_id, id, reserva_id, tipo, monto, concepto, medio, anula_id, motivo)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`;
/** El inverso exacto del pago de $ 100.000, con lo que se quiera torcer. */
const inverso = (cambios: Record<string, unknown> = {}) =>
  Object.values({
    ...{ empresa: empresaId, sede: centro, id: randomUUID(), reserva: mia.id },
    ...{ tipo: 'pago', monto: '-100000', concepto: null, medio: 'efectivo' },
    ...{ anula: mia.pagos, motivo: 'repetido', ...cambios },
  });
const deConsumo = () => ({
  ...{ tipo: 'consumo', monto: '-5000', concepto: 'Agua', medio: null, anula: mia.consumos },
});

describe('inversos falsos', () => {
  it('a medias, en positivo, por otro medio, concepto o tipo, sin motivo o suelto: no', () =>
    sinAnotar(async () => {
      for (const cambios of [
        ...['-1', '-99999', '-100001', '100000', '0', 'NaN', '-100000.50'].map((monto) => ({
          monto,
        })),
        ...[{ medio: 'nequi' }, { motivo: null }, { motivo: 'otro' }, { anula: null }],
        ...[
          { ...deConsumo(), anula: null, motivo: null },
          { ...deConsumo(), anula: mia.pagos },
        ],
        { anula: null, motivo: 'repetido', monto: '100000' },
        ...[{ concepto: 'Otro' }, { monto: '-4000' }, { motivo: 'medio-equivocado' }].map((x) => ({
          ...deConsumo(),
          ...x,
        })),
      ])
        expect(
          await resultadoSql(enCentro, INSERTAR, inverso(cambios)),
          JSON.stringify(cambios),
        ).toBe(NO_ES);
    }));

  it('de otra reserva, otra sede, otra empresa, de nada o de sí mismo: no', () =>
    sinAnotar(async () => {
      const id = randomUUID();
      for (const cambios of [
        ...[otra, vecina, ajena].map(({ pagos }) => ({ anula: pagos })),
        ...[{ anula: randomUUID() }, { id, anula: id }, { reserva: otra.id }],
      ])
        for (const contexto of [enCentro, enLasDos])
          expect([NO_ES, SIN_LLAVE], JSON.stringify(cambios)).toContain(
            await resultadoSql(contexto, INSERTAR, inverso(cambios)),
          );
      const enPlaya = { sede: playa, reserva: vecina.id, anula: vecina.pagos };
      const enB = { empresa: hotelB.empresaId, sede: hotelB.sedeId, reserva: ajena.id };
      for (const cambios of [enPlaya, { ...enB, anula: ajena.pagos }])
        for (const contexto of [enCentro, enLasDos])
          expect([NO_ES, SIN_PERMISO]).toContain(
            await resultadoSql(contexto, INSERTAR, inverso(cambios)),
          );
    }));

  it('el exacto entra una vez, no dos, ni a la vez, y no se deja anular', async () => {
    const a = { reserva: otra.id, anula: otra.pagos };
    const alaVez = await Promise.all(
      Array.from({ length: 5 }, () => resultadoSql(enCentro, INSERTAR, inverso(a))),
    );
    expect(alaVez.sort()).toEqual([1, REPETIDO, REPETIDO, REPETIDO, REPETIDO]);
    const [fila] = await consultar<{ id: string }>(
      'SELECT id FROM movimientos_folio WHERE anula_id = $1',
      [otra.pagos],
    );
    await sinAnotar(async () => {
      for (const monto of ['100000', '-100000'])
        expect(
          await resultadoSql(enCentro, INSERTAR, inverso({ ...a, anula: fila!.id, monto })),
        ).toBe(NO_ES);
    });
  });
});

describe('saltarse el disparador', () => {
  it('apagarlo, quitarlo, reemplazarlo, ponerle otro encima o quitar las reglas: sin permiso', () =>
    sinAnotar(async () => {
      const [tabla, funcion] = ['public.movimientos_folio', 'public.anulacion_copia_al_original()'];
      const vacia = "RETURNS trigger LANGUAGE plpgsql AS 'BEGIN RETURN NEW; END'";
      for (const rol of ['gesthor_app', 'gesthor_worker', 'gesthor_lectura', 'gesthor_sesion'])
        for (const sql of [
          ...['DISABLE TRIGGER ALL', 'DISABLE TRIGGER anulacion_copia_al_original'].map(
            (x) => `ALTER TABLE ${tabla} ${x}`,
          ),
          ...['inverso', 'motivo', 'anula', 'una_anulacion', 'monto'].map(
            (x) => `ALTER TABLE ${tabla} DROP CONSTRAINT movimientos_folio_${x}`,
          ),
          `DROP TRIGGER anulacion_copia_al_original ON ${tabla}`,
          `CREATE OR REPLACE FUNCTION ${funcion} ${vacia}`,
          `ALTER FUNCTION ${funcion} SET search_path = pg_temp`,
          `ALTER FUNCTION ${funcion} OWNER TO CURRENT_USER`,
          `CREATE RULE r AS ON INSERT TO ${tabla} DO INSTEAD NOTHING`,
          `CREATE TRIGGER z BEFORE INSERT ON ${tabla} EXECUTE FUNCTION suppress_redundant_updates_trigger()`,
          'SET LOCAL session_replication_role = replica',
          `UPDATE ${tabla} SET anula_id = NULL, motivo = NULL`,
          `UPDATE ${tabla} SET motivo = 'repetido'`,
          `DELETE FROM ${tabla} WHERE anula_id IS NOT NULL`,
        ])
          expect(await resultadoSql(enCentro, sql, [], rol), `${rol} ${sql}`).toBe(SIN_PERMISO);
    }));

  it('con search_path, una tabla temporal gemela o sin RLS: el inverso falso sigue sin entrar', () =>
    sinAnotar(async () => {
      const falso = inverso({ monto: '-1' });
      const trampas = [
        ['SET LOCAL search_path = pg_temp, public'],
        [
          'CREATE TEMP TABLE movimientos_folio (LIKE public.movimientos_folio)',
          `INSERT INTO pg_temp.movimientos_folio SELECT empresa_id, sede_id, id, reserva_id, tipo, 1,
             concepto, medio, registrado_en, NULL, NULL FROM public.movimientos_folio`,
          'SET LOCAL search_path = pg_temp, public, pg_catalog',
        ],
        ['SET LOCAL row_security = off'],
        ['SET CONSTRAINTS ALL DEFERRED'],
      ];
      for (const trampa of trampas) {
        const codigo = await comoRol(enCentro, async (c) => {
          for (const sql of trampa) await c.query(sql);
          return (await c.query(INSERTAR, falso)).rowCount;
        }).catch((e: { code?: string }) => e.code);
        expect([NO_ES, SIN_PERMISO], `${trampa[0]}: ${codigo}`).toContain(codigo);
      }
    }));

  it('pisar con ON CONFLICT o MERGE, o poner la hora: sin permiso', () =>
    sinAnotar(async () => {
      const pisar = `${INSERTAR} ON CONFLICT (empresa_id, anula_id) DO UPDATE SET motivo = 'repetido'`;
      expect(await resultadoSql(enCentro, pisar, inverso())).toBe(SIN_PERMISO);
      const conHora = INSERTAR.replace('motivo)', 'motivo, registrado_en)').replace(
        '$10)',
        "$10, '2020-01-01')",
      );
      expect(await resultadoSql(enCentro, conHora, inverso())).toBe(SIN_PERMISO);
      const mezclar = `MERGE INTO public.movimientos_folio m USING (SELECT 1) x ON m.anula_id IS NULL
        WHEN MATCHED THEN DELETE`;
      expect(await resultadoSql(enCentro, mezclar)).toBe(SIN_PERMISO);
    }));
});
