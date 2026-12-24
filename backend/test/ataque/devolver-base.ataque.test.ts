import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { condiciones } from './apoyo-cambios';
import { aFavor, devolucion, devolver, sinFuga } from './apoyo-devolver';
import { resultadoSql } from './apoyo-disponibilidad';
import { limpiarFolios, sinAnotar } from './apoyo-folios';
import { enVenta } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Con las credenciales de la API robadas (#236): qué deja hacer la base con un pago en contra. */
const { hotelA, hotelB } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
const enCentro = { empresaId, activa: centro };
const enLasDos = { ...enCentro, sedes: [centro, playa] };
const [SIN_PERMISO, SIN_LLAVE, REPETIDO, NO_ES] = ['42501', '23503', '23505', '23514'];
interface Cuenta {
  readonly id: string;
  readonly pago: string;
  readonly mov: string;
}
let mia: Cuenta;
let vecina: Cuenta;
let ajena: Cuenta;

usarIpsDesde(26624);
beforeAll(async () => {
  await limpiarFolios();
  const conDevolucion = async (hotel: 'hotelA' | 'hotelB' = 'hotelA', sede?: string) => {
    const dueno = await como('dueno', hotel, sede);
    await condiciones(dueno, { diasCancelacionGratis: 7 });
    const { tipoId } = await enVenta(dueno, 1);
    const { id, abono } = await aFavor(dueno, tipoId);
    const uno = devolucion({ monto: '1000.00' });
    sinFuga(await devolver(dueno, id, uno), 200, 'devolver');
    return { id, pago: abono.movimientoId, mov: uno.movimientoId };
  };
  mia = await conDevolucion();
  vecina = await conDevolucion('hotelA', playa);
  ajena = await conDevolucion('hotelB');
});
afterAll(async () => {
  await limpiarFolios();
});

const INSERTAR = `INSERT INTO public.movimientos_folio
  (empresa_id, sede_id, id, reserva_id, tipo, monto, concepto, medio, anula_id, motivo, cuenta)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`;
/** Una devolución de $ 1.000 en efectivo, con lo que se quiera torcer. */
const fila = (cambios: Record<string, unknown> = {}) =>
  Object.values({
    ...{ empresa: empresaId, sede: centro, id: randomUUID(), reserva: mia.id },
    ...{ tipo: 'pago', monto: '-1000', concepto: null, medio: 'efectivo' },
    ...{ anula: null, motivo: null, cuenta: 1, ...cambios },
  });
const todas = async (
  filas: readonly Record<string, unknown>[],
  esperado: string,
  contexto: object = enCentro,
) => {
  for (const cambios of filas)
    expect(await resultadoSql(contexto, INSERTAR, fila(cambios)), JSON.stringify(cambios)).toBe(
      esperado,
    );
};

it('a medias: con motivo y sin original, al revés, con centavos, enorme, sin medio o con concepto', () =>
  sinAnotar(() =>
    todas(
      [
        ...[{ motivo: 'repetido' }, { monto: '1000', motivo: 'repetido' }, { anula: mia.pago }],
        ...['0', '-0', '-0.99', '-1.50', 'NaN', '-1000000000001'].map((monto) => ({ monto })),
        ...[{ medio: null }, { medio: 'cheque' }, { concepto: 'Agua' }, { tipo: 'devolucion' }],
        ...[0, 6, -1].map((cuenta) => ({ cuenta })),
      ],
      NO_ES,
    ),
  ));

it('un consumo en contra que no anula a nadie sigue sin entrar', () =>
  sinAnotar(() =>
    todas(
      ['-1', '-1000', '-100000000'].map((monto) => ({
        ...{ tipo: 'consumo', concepto: 'Agua', medio: null, monto },
      })),
      NO_ES,
    ),
  ));

describe('anular la devolución', () => {
  const inversa = { monto: '1000', motivo: 'repetido' };

  it('en negativo, a medias, por otro medio, como consumo, o la de otra reserva, sede o empresa: no', () =>
    sinAnotar(async () => {
      const a = { ...inversa, anula: mia.mov };
      await todas(
        [
          ...['-1000', '999', '1001', '240000'].map((monto) => ({ ...a, monto })),
          ...[{ medio: 'nequi' }, { tipo: 'consumo', concepto: 'Agua', medio: null }].map((x) => ({
            ...a,
            ...x,
          })),
          ...[vecina.mov, ajena.mov, randomUUID()].map((anula) => ({ ...inversa, anula })),
        ],
        NO_ES,
      );
    }));

  it('la exacta entra una vez, no dos ni a la vez, toma la cuenta de la original y no se anula', async () => {
    const id = randomUUID();
    const a = { ...inversa, anula: mia.mov, cuenta: 5 };
    const rs = await Promise.all(
      [id, ...Array.from({ length: 4 }, () => randomUUID())].map((uno) =>
        resultadoSql(enCentro, INSERTAR, fila({ ...a, id: uno })),
      ),
    );
    expect(rs.sort()).toEqual([1, REPETIDO, REPETIDO, REPETIDO, REPETIDO]);
    const enLaCinco = 'SELECT 1 FROM public.movimientos_folio WHERE anula_id = $1 AND cuenta <> 1';
    expect(await resultadoSql(enCentro, enLaCinco, [mia.mov])).toBe(0);
    await sinAnotar(() => todas([{ ...inversa, monto: '-1000', anula: id }], NO_ES));
  });
});

it('en otra sede, otra empresa, sin contexto o como otro rol: nada, y lo devuelto no se toca', () =>
  sinAnotar(async () => {
    const enPlaya = { sede: playa, reserva: vecina.id };
    const enB = { empresa: hotelB.empresaId, sede: hotelB.sedeId, reserva: ajena.id };
    for (const contexto of [enCentro, enLasDos, {}])
      await todas([enPlaya, enB], SIN_PERMISO, contexto);
    await todas(
      [vecina.id, ajena.id, randomUUID()].map((reserva) => ({ reserva })),
      SIN_LLAVE,
    );
    for (const rol of ['gesthor_worker', 'gesthor_lectura', 'gesthor_sesion'])
      expect(await resultadoSql(enCentro, INSERTAR, fila(), rol), rol).toBe(SIN_PERMISO);
    for (const rol of ['gesthor_app', 'gesthor_worker'])
      for (const sql of [
        'UPDATE public.movimientos_folio SET monto = -1 WHERE monto < 0',
        "UPDATE public.movimientos_folio SET medio = 'nequi' WHERE monto < 0",
        'DELETE FROM public.movimientos_folio WHERE monto < 0',
        'ALTER TABLE public.movimientos_folio DROP CONSTRAINT movimientos_folio_inverso',
      ])
        expect(await resultadoSql(enCentro, sql, [], rol), `${rol} ${sql}`).toBe(SIN_PERMISO);
  }));
