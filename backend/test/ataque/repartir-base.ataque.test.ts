import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { anular } from './apoyo-anular';
import { comoRol, resultadoSql } from './apoyo-disponibilidad';
import { desdeHoy, limpiarFolios, pagar, pago, sinAnotar, sinFuga } from './apoyo-folios';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { consumido, repartida } from './apoyo-repartos';
import { despedir, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Con las credenciales de la API robadas (#96): qué deja hacer la base sobre cómo se divide una cuenta. */
const { hotelA, hotelB } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
const enCentro = { empresaId, activa: centro };
const deB = { empresaId: hotelB.empresaId, activa: hotelB.sedeId };
const SIN_PERMISO = '42501';
const SIN_LLAVE = '23503';
const FUERA_DE_RANGO = '23514';
interface Cuenta {
  readonly llamar: Llamar;
  readonly id: string;
  readonly agua: string;
}
let mia: Cuenta;
let vecina: Cuenta;
let ajena: Cuenta;

usarIpsDesde(24576);
beforeAll(async () => {
  await limpiarFolios();
  const dividida = async (hotel: 'hotelA' | 'hotelB', sede?: string): Promise<Cuenta> => {
    const { tipoId } = await enVenta(await como('dueno', hotel, sede), 2);
    const { llamar } = (await recepcionistas(1, hotel, sede))[0]!;
    const id = await desdeHoy(llamar, tipoId);
    const agua = await consumido(llamar, id);
    await repartida(llamar, id, 0, [agua, 0, 100]);
    return { llamar, id, agua };
  };
  mia = await dividida('hotelA');
  vecina = await dividida('hotelA', playa);
  ajena = await dividida('hotelB');
});
afterAll(async () => {
  await despedir();
  await limpiarFolios();
});

const INSERTAR = `INSERT INTO public.repartos_folio
  (empresa_id, sede_id, reserva_id, version, consumo_id, porcentajes) VALUES ($1, $2, $3, $4, $5, $6)`;
const fila = (cambios: Record<string, unknown> = {}) =>
  Object.values({
    ...{ empresa: empresaId, sede: centro, reserva: mia.id, version: 2 },
    ...{ consumo: mia.agua, partes: '{100,0,0,0,0}' },
    ...cambios,
  });

describe('permisos', () => {
  it('cambiar, borrar, vaciar o quitar la protección: ningún rol puede', () =>
    sinAnotar(async () => {
      for (const rol of ['gesthor_app', 'gesthor_worker', 'gesthor_lectura', 'gesthor_sesion'])
        for (const sql of [
          "UPDATE public.repartos_folio SET porcentajes = '{0,100,0,0,0}'",
          'UPDATE public.repartos_folio SET version = version',
          'UPDATE public.movimientos_folio SET cuenta = 2',
          'DELETE FROM public.repartos_folio',
          'TRUNCATE public.repartos_folio',
          'SELECT 1 FROM public.repartos_folio FOR UPDATE',
          'ALTER TABLE public.repartos_folio DISABLE ROW LEVEL SECURITY',
          'DROP POLICY aislamiento ON public.repartos_folio',
          'DROP TABLE public.repartos_folio',
        ])
          expect(await resultadoSql(enCentro, sql, [], rol), `${rol} ${sql}`).toBe(SIN_PERMISO);
    }));

  it('poner el id, o pisar lo guardado: sin permiso; repetir la versión, tampoco', () =>
    sinAnotar(async () => {
      const conId = INSERTAR.replace('es)', 'es, id)').replace('$6)', '$6, gen_random_uuid())');
      expect(await resultadoSql(enCentro, conId, fila())).toBe(SIN_PERMISO);
      const pisar = `${INSERTAR} ON CONFLICT ON CONSTRAINT repartos_folio_una_vez DO UPDATE SET version = 9`;
      expect(await resultadoSql(enCentro, pisar, fila({ version: 1 }))).toBe(SIN_PERMISO);
      expect(await resultadoSql(enCentro, INSERTAR, fila({ version: 1 }))).toBe('23505');
    }));

  it('los demás roles ni leen ni insertan', () =>
    sinAnotar(async () => {
      for (const rol of ['gesthor_worker', 'gesthor_lectura', 'gesthor_sesion']) {
        const leer = 'TABLE public.repartos_folio';
        expect(await resultadoSql(enCentro, leer, [], rol), rol).toBe(SIN_PERMISO);
        expect(await resultadoSql(enCentro, INSERTAR, fila(), rol), rol).toBe(SIN_PERMISO);
      }
    }));
});

describe('aislamiento', () => {
  it('cada contexto lee solo lo suyo y sin contexto nada', async () => {
    for (const [contexto, cuantas] of [
      ...([
        [{}, 0],
        [{ empresaId }, 0],
        [enCentro, 1],
        [deB, 1],
      ] as const),
      [{ ...enCentro, sedes: [centro, playa] }, 2],
      [{ empresaId, activa: hotelB.sedeId }, 0],
      [{ empresaId, activa: centro, sedes: [centro, hotelB.sedeId] }, 1],
    ] as const) {
      const leer = 'SELECT 1 FROM public.repartos_folio';
      expect(await resultadoSql(contexto, leer), JSON.stringify(contexto)).toBe(cuantas);
    }
  });

  it('en otra sede, otra empresa o sin contexto, RLS; con una reserva o un consumo ajeno, la llave', () =>
    sinAnotar(async () => {
      const enPlaya = { sede: playa, reserva: vecina.id, consumo: vecina.agua };
      const enB = { empresa: hotelB.empresaId, sede: hotelB.sedeId, reserva: ajena.id };
      for (const [contexto, cambios] of [
        [{ ...enCentro, sedes: [centro, playa] }, enPlaya],
        [enCentro, { ...enB, consumo: ajena.agua }],
        [{}, {}],
        [{ sedes: [centro] }, {}],
      ] as const)
        expect(await resultadoSql(contexto, INSERTAR, fila(cambios))).toBe(SIN_PERMISO);
      for (const cambios of [
        ...[vecina.id, ajena.id, randomUUID()].map((reserva) => ({ reserva, consumo: null })),
        ...[vecina.agua, ajena.agua, randomUUID()].map((consumo) => ({ consumo })),
      ])
        expect(await resultadoSql(enCentro, INSERTAR, fila(cambios))).toBe(SIN_LLAVE);
    }));
});

it('porcentajes, versiones y cuentas sin sentido: la base los rechaza', () =>
  sinAnotar(async () => {
    for (const partes of [
      ...['{}', '{100}', '{99,0,0,0,0}', '{50,49,0,0,0}', '{150,-50,0,0,0}', '{100,0,0,0,0,0}'],
      ...['{100,0,0,0,NULL}', '{{100,0,0,0,0}}', '[0:4]={100,0,0,0,0}', '[2:6]={100,0,0,0,0}'],
    ])
      expect(await resultadoSql(enCentro, INSERTAR, fila({ partes })), partes).toBe(FUERA_DE_RANGO);
    for (const version of [0, -1, 1001])
      expect(await resultadoSql(enCentro, INSERTAR, fila({ version }))).toBe(FUERA_DE_RANGO);
    const mov = `INSERT INTO public.movimientos_folio
      (empresa_id, sede_id, id, reserva_id, tipo, monto, concepto, medio, cuenta)
      VALUES ($1, $2, gen_random_uuid(), $3, $4, 1, $5, $6, $7)`;
    const de = [empresaId, centro, mia.id];
    for (const cuenta of [0, -1, 6, 32767])
      expect(await resultadoSql(enCentro, mov, [...de, 'pago', null, 'nequi', cuenta])).toBe(
        FUERA_DE_RANGO,
      );
    expect(await resultadoSql(enCentro, mov, [...de, 'consumo', 'Agua', null, 2])).toBe(
      FUERA_DE_RANGO,
    );
  }));

it('la anulación de un pago vuelve a su cuenta, aunque la API anterior no la mande o mande otra', async () => {
  const { llamar, id } = mia;
  for (const cuenta of [null, 5]) {
    const uno = pago({ cuenta: 2, monto: '1000.00', saldoVisto: '5000.00' });
    sinFuga(await pagar(llamar, id, uno), 200, 'pago');
    const guardada = await comoRol(enCentro, async (c) => {
      const { rows } = await c.query<{ cuenta: number }>(
        `INSERT INTO public.movimientos_folio (empresa_id, sede_id, id, reserva_id, tipo, monto, medio,
           anula_id, motivo${cuenta ? ', cuenta' : ''})
         VALUES ($1, $2, gen_random_uuid(), $3, 'pago', -1000, 'efectivo', $4, 'repetido'${cuenta ? `, ${cuenta}` : ''})
         RETURNING cuenta`,
        [empresaId, centro, id, uno.movimientoId],
      );
      return rows[0]!.cuenta;
    });
    expect(guardada).toBe(2);
  }
});

it('el evento dice cuántos consumos cambiaron y nunca qué consumió', async () => {
  sinFuga(await anular(vecina.llamar, vecina.id, 'consumos', vecina.agua), 200, 'anular');
  const [e] = await consultar<{ carga: Record<string, unknown> }>(
    `SELECT carga FROM plataforma.outbox
      WHERE tipo = 'folios.cuenta-repartida' AND carga->>'reservaId' = $1`,
    [vecina.id],
  );
  expect(e!.carga).toEqual({
    ...{ reservaId: vecina.id, numero: expect.any(Number) as number, huespedId: null, version: 1 },
    ...{ hospedaje: null, consumos: 1 },
    ...{ cuentasAntes: 1, cuentas: 2 },
  });
});
