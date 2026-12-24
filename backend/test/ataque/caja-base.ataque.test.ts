import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  cajaDe,
  cerrada,
  cerrar,
  conCaja,
  conteo,
  guardada,
  sinFuga,
  sinTocarCajas,
  sqlDe,
} from './apoyo-caja';
import { resultadoSql } from './apoyo-disponibilidad';
import { limpiarFolios, desdeHoy, pagarSinAbrir as pagar, pago } from './apoyo-folios';
import { despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Con las credenciales de la API robadas (#97): qué deja hacer la base sobre las cajas y a cuál va cada pago. */
const { hotelA, hotelB } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
const enCentro = { empresaId, activa: centro };
const deB = { empresaId: hotelB.empresaId, activa: hotelB.sedeId };
const TABLAS = ['turnos_caja', 'arqueos_caja'];
const SIN_PERMISO = '42501';
const SIN_LLAVE = '23503';
const FUERA_DE_RANGO = '23514';
const REPETIDA = '23505';
let ana: Empleado;
let bea: Empleado;
let abierta: string;
let cerradaDeBea: string;
let reserva: string;
let cobro: string;

usarIpsDesde(28416);
beforeAll(async () => {
  await limpiarFolios();
  const { tipoId } = await enVenta(await como('dueno'), 2);
  [ana, bea] = (await recepcionistas(2)) as [Empleado, Empleado];
  abierta = await conCaja(ana.llamar);
  cerradaDeBea = await conCaja(bea.llamar);
  expect(cerrada(await cerrar(bea.llamar, cerradaDeBea))).toBe(true);
  reserva = await desdeHoy(ana.llamar, tipoId);
  const p = pago({ monto: '1000.00' });
  sinFuga(await pagar(ana.llamar, reserva, p), 200, 'pagar');
  cobro = p.movimientoId;
});
afterAll(async () => {
  await despedir();
  await limpiarFolios();
});

const ABRIR = `INSERT INTO public.turnos_caja (empresa_id, sede_id, id, base) VALUES ($1, $2, $3, $4)`;
const CERRAR = 'UPDATE public.turnos_caja SET cerrado_por = abierto_por WHERE id = $1';
const CONTAR = `INSERT INTO public.arqueos_caja (empresa_id, sede_id, turno_id, medio, esperado, contado)
  VALUES ($1, $2, $3, $4, 0, 0)`;

describe('permisos', () => {
  it('cambiar, borrar, vaciar o quitar la protección: ningún rol puede', () =>
    sinTocarCajas(async () => {
      for (const rol of ['gesthor_app', 'gesthor_worker', 'gesthor_lectura', 'gesthor_sesion'])
        for (const sql of [
          ...['base = 0', 'cerrado_en = NULL', 'abierto_en = now()', 'id = id'].map(
            (c) => `UPDATE public.turnos_caja SET ${c}`,
          ),
          `UPDATE public.turnos_caja SET abierto_por = '${bea.cuentaId}'`,
          'UPDATE public.arqueos_caja SET contado = esperado, motivo = NULL',
          'UPDATE public.movimientos_folio SET turno_id = NULL',
          `UPDATE public.movimientos_folio SET turno_id = '${cerradaDeBea}'`,
          'DELETE FROM public.movimientos_folio WHERE turno_id IS NOT NULL',
          ...TABLAS.flatMap((t) => [
            ...[`DELETE FROM public.${t}`, `TRUNCATE public.${t} CASCADE`],
            ...[`DROP TABLE public.${t} CASCADE`, `DROP POLICY aislamiento ON public.${t}`],
            `ALTER TABLE public.${t} NO FORCE ROW LEVEL SECURITY`,
          ]),
          'DROP POLICY cerrar_una_vez ON public.turnos_caja',
          'ALTER TABLE public.turnos_caja DISABLE TRIGGER cerrar_caja_contada',
          'ALTER TABLE public.movimientos_folio DISABLE TRIGGER pago_en_su_caja',
          'SET LOCAL session_replication_role = replica',
        ])
          expect(await resultadoSql(enCentro, sql, [], rol), `${rol} ${sql}`).toBe(SIN_PERMISO);
    }));

  it('los demás roles ni leen ni escriben', () =>
    sinTocarCajas(async () => {
      for (const rol of ['gesthor_worker', 'gesthor_lectura', 'gesthor_sesion']) {
        for (const t of TABLAS)
          expect(await resultadoSql(enCentro, `TABLE public.${t}`, [], rol), rol).toBe(SIN_PERMISO);
        const valores = [empresaId, centro, randomUUID(), 0];
        expect(await resultadoSql(enCentro, ABRIR, valores, rol)).toBe(SIN_PERMISO);
        expect(await resultadoSql(enCentro, CERRAR, [abierta], rol)).toBe(SIN_PERMISO);
      }
    }));

  it('decir a qué caja va un pago, o abrir a nombre de otro: sin permiso', () =>
    sinTocarCajas(async () => {
      const cobrar = `INSERT INTO public.movimientos_folio
        (empresa_id, sede_id, id, reserva_id, tipo, monto, medio, turno_id) VALUES ($1, $2, $3, $4, 'pago', 1, 'nequi', $5)`;
      for (const turno of [abierta, cerradaDeBea, null]) {
        const valores = [empresaId, centro, randomUUID(), reserva, turno];
        expect(await sqlDe(ana, enCentro, cobrar, valores)).toBe(SIN_PERMISO);
      }
      const aNombreDe = ABRIR.replace('base)', 'base, abierto_por)').replace('$4)', '$4, $5)');
      const valores = [empresaId, centro, randomUUID(), 0, ana.cuentaId];
      expect(await sqlDe(bea, enCentro, aNombreDe, valores)).toBe(SIN_PERMISO);
      const pisar = `${ABRIR} ON CONFLICT (empresa_id, id) DO UPDATE SET base = 1`;
      expect(await sqlDe(ana, enCentro, pisar, [empresaId, centro, abierta, 0])).toBe(SIN_PERMISO);
    }));
});

describe('aislamiento', () => {
  it('cada contexto lee solo lo suyo y sin contexto nada', async () => {
    for (const [contexto, turnos, arqueos] of [
      ...[[{}, 0, 0] as const, [{ empresaId }, 0, 0] as const, [enCentro, 2, 4] as const],
      ...[[{ ...enCentro, activa: playa }, 0, 0] as const, [deB, 0, 0] as const],
      [{ empresaId: hotelB.empresaId, activa: centro }, 0, 0] as const,
    ])
      expect(
        await Promise.all(TABLAS.map((t) => resultadoSql(contexto, `SELECT 1 FROM public.${t}`))),
        JSON.stringify(contexto),
      ).toEqual([turnos, arqueos]);
  });

  it('abrir, contar o cerrar en otra sede o empresa: RLS lo impide', () =>
    sinTocarCajas(async () => {
      const lasDos = { ...enCentro, sedes: [centro, playa] };
      const enPlaya = [empresaId, playa];
      for (const [contexto, donde] of [
        [lasDos, enPlaya],
        [enCentro, [hotelB.empresaId, hotelB.sedeId]],
        [deB, [empresaId, centro]],
        [{}, [empresaId, centro]],
      ] as const) {
        expect(await sqlDe(bea, contexto, ABRIR, [...donde, randomUUID(), 0])).toBe(SIN_PERMISO);
        const contar = [...donde, abierta, 'nequi'];
        expect(await sqlDe(bea, contexto, CONTAR, contar)).toBe(SIN_PERMISO);
      }
      const desdePlaya = { empresaId, activa: playa, sedes: [centro, playa] };
      expect(await sqlDe(bea, desdePlaya, CERRAR, [abierta])).toBe(0);
      expect(await sqlDe(bea, deB, CERRAR, [abierta])).toBe(0);
      // El arqueo de una caja de otra sede, desde la activa: la llave no la encuentra.
      expect(await sqlDe(bea, desdePlaya, CONTAR, [...enPlaya, abierta, 'nequi'])).toBe(SIN_LLAVE);
      // Una cuenta de otra empresa, o ninguna, no abre caja aquí.
      const suelta = [empresaId, centro, randomUUID(), 0];
      const [deOtra] = (await recepcionistas(1, 'hotelB')) as [Empleado];
      expect(await sqlDe(deOtra, enCentro, ABRIR, suelta)).toBe(SIN_LLAVE);
      expect(await resultadoSql(enCentro, ABRIR, suelta)).toBe('23502');
    }));
});

it('lo cerrado no se amplía ni se vuelve a cerrar, y nada se cierra sin contar', () =>
  sinTocarCajas(async () => {
    expect(await sqlDe(bea, enCentro, CERRAR, [cerradaDeBea])).toBe(0);
    expect(await sqlDe(ana, enCentro, CERRAR, [abierta])).toBe(FUERA_DE_RANGO);
    const otra = [empresaId, centro, randomUUID(), 0];
    expect(await sqlDe(ana, enCentro, ABRIR, otra)).toBe(REPETIDA);
    for (const medio of ['efectivo', 'nequi'])
      expect(await sqlDe(bea, enCentro, CONTAR, [empresaId, centro, cerradaDeBea, medio])).toBe(
        REPETIDA,
      );
    for (const base of ['-1', '0.5', 'NaN', '100000001', 'Infinity'])
      expect(['23514', '22003'], base).toContain(
        await sqlDe(bea, enCentro, ABRIR, [empresaId, centro, randomUUID(), base]),
      );
  }));

it('un pago por SQL cae en la caja de quien firma la transacción, y su anulación en la del original', async () => {
  const COBRAR = `INSERT INTO public.movimientos_folio
    (empresa_id, sede_id, id, reserva_id, tipo, monto, medio, anula_id, motivo) VALUES ($1, $2, $3, $4, 'pago', $5, 'efectivo', $6, $7)`;
  const [deBea, inverso] = [randomUUID(), randomUUID()];
  const llave = [empresaId, centro];
  const suelto = [...llave, deBea, reserva, 5, null, null];
  expect(await sqlDe(bea, enCentro, COBRAR, suelto)).toBe(1);
  // La de Bea ya se cerró: no vuelve a recibir.
  expect(await cajaDe(deBea)).toBeNull();
  const anulacion = [...llave, inverso, reserva, -1000, cobro, 'repetido'];
  expect(await sqlDe(bea, enCentro, COBRAR, anulacion)).toBe(1);
  expect(await cajaDe(inverso)).toBe(abierta);
  expect(cerrada(await cerrar(ana.llamar, abierta, conteo()))).toBe(true);
  expect((await guardada(abierta))?.cerradoPor).toBe(ana.cuentaId);
});
