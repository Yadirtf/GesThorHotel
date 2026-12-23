import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { resultadoSql } from './apoyo-disponibilidad';
import { cargar, desdeHoy, limpiarFolios, sinAnotar } from './apoyo-folios';
import { despedir, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Con las credenciales de la API robadas (#86): qué deja hacer la base sobre los movimientos de la cuenta. */
const { hotelA, hotelB } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
const enCentro = { empresaId, activa: centro };
const deB = { empresaId: hotelB.empresaId, activa: hotelB.sedeId };
const SIN_PERMISO = '42501';
const SIN_LLAVE = '23503';
const FUERA_DE_RANGO = '23514';
let mia: string;
let vecina: string;
let ajena: string;

usarIpsDesde(3840);
beforeAll(async () => {
  await limpiarFolios();
  const conConsumo = async (hotel: 'hotelA' | 'hotelB', sede?: string) => {
    const { tipoId } = await enVenta(await como('dueno', hotel, sede), 1);
    const { llamar } = (await recepcionistas(1, hotel, sede))[0]!;
    const id = await desdeHoy(llamar, tipoId);
    expect((await cargar(llamar, id)).estado).toBe(200);
    return id;
  };
  mia = await conConsumo('hotelA');
  vecina = await conConsumo('hotelA', playa);
  ajena = await conConsumo('hotelB');
});
afterAll(async () => {
  await despedir();
  await limpiarFolios();
});

const INSERTAR = `INSERT INTO public.movimientos_folio
  (empresa_id, sede_id, id, reserva_id, tipo, monto, concepto, medio) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`;
const fila = (cambios: Record<string, unknown> = {}) =>
  Object.values({
    ...{ empresa: empresaId, sede: centro, id: randomUUID(), reserva: mia },
    ...{ tipo: 'pago', monto: '1000', concepto: null, medio: 'efectivo' },
    ...cambios,
  });

describe('permisos', () => {
  it('cambiar, borrar, vaciar, bloquear o quitar la protección: ningún rol puede', () =>
    sinAnotar(async () => {
      for (const rol of ['gesthor_app', 'gesthor_worker', 'gesthor_lectura', 'gesthor_sesion'])
        for (const sql of [
          'UPDATE public.movimientos_folio SET monto = 1',
          'UPDATE public.movimientos_folio SET reserva_id = reserva_id',
          'DELETE FROM public.movimientos_folio',
          'TRUNCATE public.movimientos_folio',
          'SELECT 1 FROM public.movimientos_folio FOR UPDATE',
          'ALTER TABLE public.movimientos_folio DISABLE ROW LEVEL SECURITY',
          'ALTER TABLE public.movimientos_folio NO FORCE ROW LEVEL SECURITY',
          'DROP POLICY aislamiento ON public.movimientos_folio',
          'DROP TABLE public.movimientos_folio',
        ])
          expect(await resultadoSql(enCentro, sql, [], rol), `${rol} ${sql}`).toBe(SIN_PERMISO);
    }));

  it('repetir la llave para pisar lo guardado, o poner la hora: sin permiso', () =>
    sinAnotar(async () => {
      const pisar = `${INSERTAR} ON CONFLICT (empresa_id, id) DO UPDATE SET monto = 1`;
      expect(await resultadoSql(enCentro, pisar, fila())).toBe(SIN_PERMISO);
      const conHora = INSERTAR.replace('medio)', 'medio, registrado_en)').replace(
        '$8)',
        '$8, now())',
      );
      expect(await resultadoSql(enCentro, conHora, fila())).toBe(SIN_PERMISO);
    }));

  it('los demás roles ni leen ni insertan', () =>
    sinAnotar(async () => {
      for (const rol of ['gesthor_worker', 'gesthor_lectura', 'gesthor_sesion']) {
        const leer = 'TABLE public.movimientos_folio';
        expect(await resultadoSql(enCentro, leer, [], rol), rol).toBe(SIN_PERMISO);
        expect(await resultadoSql(enCentro, INSERTAR, fila(), rol), rol).toBe(SIN_PERMISO);
      }
    }));
});

describe('aislamiento', () => {
  it('cada contexto lee solo lo suyo y sin contexto nada', async () => {
    for (const [contexto, cuantas] of [
      [{}, 0],
      [{ empresaId }, 0],
      [enCentro, 1],
      [{ ...enCentro, sedes: [centro, playa] }, 2],
      [deB, 1],
      [{ empresaId, activa: hotelB.sedeId }, 0],
      [{ empresaId: hotelB.empresaId, activa: centro }, 0],
      [{ empresaId, activa: centro, sedes: [centro, hotelB.sedeId] }, 1],
    ] as const)
      expect(
        await resultadoSql(contexto, 'SELECT 1 FROM public.movimientos_folio'),
        JSON.stringify(contexto),
      ).toBe(cuantas);
  });

  it('insertar en otra sede, otra empresa o sin contexto: RLS lo impide', () =>
    sinAnotar(async () => {
      const enPlaya = { sede: playa, reserva: vecina };
      const enB = { empresa: hotelB.empresaId, sede: hotelB.sedeId, reserva: ajena };
      for (const [contexto, cambios] of [
        [{ ...enCentro, sedes: [centro, playa] }, enPlaya],
        [enCentro, enPlaya],
        [enCentro, enB],
        [{}, {}],
        [{ sedes: [centro] }, {}],
      ] as const)
        expect(await resultadoSql(contexto, INSERTAR, fila(cambios))).toBe(SIN_PERMISO);
    }));

  it('apuntar a una reserva de otra sede, otra empresa o que no existe: la llave lo impide', () =>
    sinAnotar(async () => {
      for (const reserva of [vecina, ajena, randomUUID()])
        expect(await resultadoSql(enCentro, INSERTAR, fila({ reserva }))).toBe(SIN_LLAVE);
    }));
});

it('montos, tipos y textos sin sentido: la base los rechaza', () =>
  sinAnotar(async () => {
    const cola = { tipo: 'consumo', concepto: 'Agua', medio: null };
    for (const cambios of [
      ...['0', '-1000', '1.50', 'NaN', '1000000000001'].map((monto) => ({ monto })),
      ...['0', '-1', '0.99', 'NaN', '100000001'].map((monto) => ({ ...cola, monto })),
      ...[{ medio: 'cheque' }, { medio: null }, { concepto: 'Agua' }, { tipo: 'anulacion' }],
      ...[
        { ...cola, concepto: 'A' },
        { ...cola, concepto: 'a'.repeat(81) },
      ],
      ...[
        { ...cola, medio: 'nequi' },
        { ...cola, concepto: null },
      ],
    ])
      expect(await resultadoSql(enCentro, INSERTAR, fila(cambios)), JSON.stringify(cambios)).toBe(
        FUERA_DE_RANGO,
      );
  }));
