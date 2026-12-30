import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { cancelar } from './apoyo-cambios';
import { cerrar, conAviso, limpiarCierres, marca, noche, pedido, reservada } from './apoyo-cierre';
import { comoRol, resultadoSql } from './apoyo-disponibilidad';
import { cargar, desdeHoy, limpiarFolios, sinAnotar } from './apoyo-folios';
import { consultar } from './apoyo-habitaciones';
import { contador, SEMANA, ver } from './apoyo-informes';
import { limpiasEnVenta } from './apoyo-llegadas';
import { despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Que las cifras no se puedan inflar, y qué deja hacer la base con las credenciales de la API robadas (#110). */
const { hotelA, hotelB } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
const [SIN_PERMISO, SIN_LLAVE] = ['42501', '23503'];
let rosa: Empleado;
let ana: Empleado;
let t: Awaited<ReturnType<typeof limpiasEnVenta>>;

usarIpsDesde(55296);
beforeAll(async () => {
  await limpiarFolios();
  await limpiarCierres();
  rosa = (await recepcionistas(1))[0]!;
  ana = await contador();
});
afterAll(async () => {
  await despedir();
  await limpiarFolios();
  await limpiarCierres();
});
beforeEach(async () => {
  await limpiarFolios();
  await limpiarCierres();
  t = await limpiasEnVenta(await como('dueno'), 3);
});
const vigentes = async () => {
  const { cumplido, porVenir, cobrosPorCancelar } = await ver(ana.llamar);
  return {
    noches: cumplido.vendidas + porVenir.vendidas,
    ingreso: [cumplido.ingreso, porVenir.ingreso],
    cobrosPorCancelar,
  };
};

describe('las cifras', () => {
  it('cancelada o sin llegar deja de contar y su cobro va aparte, aunque esté inflado', async () => {
    const vendida = await desdeHoy(rosa.llamar, t.tipoId, { habitacionId: t.ids[0] });
    const sinLlegar = await reservada(empresaId, t.ids[1]!);
    await reservada(empresaId, t.ids[2]!, -2, -1);
    expect(await vigentes()).toMatchObject({ noches: 5, cobrosPorCancelar: '0.00' });
    await conAviso(centro, 3);
    expect((await cancelar(rosa.llamar, vendida, '48000.00')).estado).toBe(200);
    expect(
      (await cerrar(rosa.llamar, pedido([marca(sinLlegar, '40000.00')]))).estado,
      'cerrar',
    ).toBe(200);
    const quedan = { noches: 1, ingreso: ['100000.00', '0.00'], cobrosPorCancelar: '88000.00' };
    expect(await vigentes()).toEqual(quedan);
    // Escrito por fuera: nunca más del 20 % de cada una (Ley 300 de 1996, art. 65).
    await consultar('UPDATE cancelaciones SET penalidad = 146400000000 WHERE empresa_id = $1', [
      empresaId,
    ]);
    expect(await vigentes()).toEqual(quedan);
  });

  it('con más vendidas que habitaciones activas nunca pasa del 100 %', async () => {
    for (const id of t.ids) await reservada(empresaId, id, -1, 0);
    await consultar("UPDATE habitaciones SET estado = 'inactiva' WHERE sede_id = $1", [centro]);
    const { cumplido, dias } = await ver(ana.llamar);
    expect(cumplido).toMatchObject({ vendidas: 3, habitaciones: 3, ocupacion: '100.0' });
    expect(dias.filter((d) => Number(d.ocupacion ?? 0) > 100)).toEqual([]);
  });

  it('un consumo no entra en el ingreso y leer no deja ningún evento', async () => {
    const id = await desdeHoy(rosa.llamar, t.tipoId);
    const eventos = () =>
      consultar('SELECT id FROM plataforma.outbox WHERE empresa_id = $1 ORDER BY id', [empresaId]);
    expect((await cargar(rosa.llamar, id)).estado).toBe(200);
    const antes = await eventos();
    expect((await vigentes()).ingreso).toEqual(['0.00', '240000.00']);
    expect(await eventos()).toEqual(antes);
  });
});

describe('con las credenciales de la API', () => {
  const COLUMNAS = 'empresa_id, sede_id, id, reserva_id, tipo, monto, concepto';
  const enCentro = (usuario = '') => ({ empresaId, activa: centro, usuario });
  const fila = (reservaId: string) => [empresaId, centro, randomUUID(), reservaId];
  const NORMAL = `INSERT INTO public.movimientos_folio (${COLUMNAS}) VALUES ($1, $2, $3, $4, 'consumo', 5000, 'Agua')`;
  const CON_AUTOR = `INSERT INTO public.movimientos_folio (${COLUMNAS}, registrado_por)
    VALUES ($1, $2, $3, $4, 'consumo', 5000, 'Agua', $5)`;

  it('registrado_por lo pone la sesión: no se escribe, no se corrige y no puede ser de otro hotel', async () => {
    const id = await desdeHoy(rosa.llamar, t.tipoId);
    const [deB] = await consultar<{ cuenta_id: string }>(
      'SELECT cuenta_id FROM miembros WHERE id = $1',
      [hotelB.miembroId],
    );
    await sinAnotar(async () => {
      for (const autor of [ana.cuentaId, rosa.cuentaId, randomUUID(), null])
        expect(
          await resultadoSql(enCentro(rosa.cuentaId), CON_AUTOR, [...fila(id), autor]),
          String(autor),
        ).toBe(SIN_PERMISO);
      for (const sql of [
        'UPDATE public.movimientos_folio SET registrado_por = NULL',
        'ALTER TABLE public.movimientos_folio ALTER COLUMN registrado_por DROP DEFAULT',
        'ALTER TABLE public.movimientos_folio DROP CONSTRAINT movimientos_folio_registrado_por',
      ])
        expect(await resultadoSql(enCentro(rosa.cuentaId), sql), sql).toBe(SIN_PERMISO);
      for (const usuario of [deB!.cuenta_id, randomUUID()])
        expect(await resultadoSql(enCentro(usuario), NORMAL, fila(id))).toBe(SIN_LLAVE);
    });
    const agua = await cargar(rosa.llamar, id);
    expect(agua.estado).toBe(200);
    expect(agua.texto).not.toMatch(/registrado_?por/i);
    expect(agua.texto).not.toContain(rosa.cuentaId);
    expect(
      await consultar('SELECT registrado_por AS de FROM movimientos_folio WHERE reserva_id = $1', [
        id,
      ]),
    ).toEqual([{ de: rosa.cuentaId }]);
  });

  it('las noches, los cierres y lo cancelado de otra sede no se leen, tampoco por el índice nuevo', async () => {
    const enPlaya = await limpiasEnVenta(await como('dueno', 'hotelA', playa), 1);
    const enB = await limpiasEnVenta(await como('dueno', 'hotelB'), 1);
    await reservada(empresaId, enPlaya.ids[0]!);
    await reservada(hotelB.empresaId, enB.ids[0]!);
    await reservada(empresaId, t.ids[0]!, -1, 0);
    for (const [contexto, cuantas] of [
      [enCentro(), 1],
      [{ empresaId }, 0],
      [{ activa: centro }, 0],
      [{}, 0],
      [{ empresaId, activa: hotelB.sedeId }, 0],
    ] as const)
      expect(
        await comoRol(contexto, async (c) => {
          await c.query('SET LOCAL enable_seqscan = off');
          const sql = 'SELECT 1 FROM public.noches_reserva WHERE fecha BETWEEN $1 AND $2';
          return (await c.query(sql, [noche(-9), noche(9)])).rowCount;
        }),
        JSON.stringify(contexto),
      ).toBe(cuantas);
    for (const sede of [playa, hotelB.sedeId])
      for (const tabla of ['noches_reserva', 'estadias', 'cancelaciones', 'cierres_dia'])
        expect(
          await resultadoSql(enCentro(), `SELECT 1 FROM public.${tabla} WHERE sede_id = $1`, [
            sede,
          ]),
          tabla,
        ).toBe(0);
    for (const rol of ['gesthor_worker', 'gesthor_sesion', 'gesthor_lectura'])
      expect(
        await resultadoSql(enCentro(), 'SELECT 1 FROM public.noches_reserva', [], rol),
        rol,
      ).toBe(SIN_PERMISO);
    expect(SEMANA).toContain(noche(-7));
  });
});
