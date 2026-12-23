import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { resultadoSql } from './apoyo-disponibilidad';
import type { Llamar } from './apoyo-invitaciones';
import { archivado, conPlan, gerentes, type PlanPedido, sinTocar } from './apoyo-planes';
import { despedir, enVenta, sinVender } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Con las credenciales de la API robadas (#79): qué deja hacer la base sobre los planes y las reservas que los citan. */
const { hotelA, hotelB } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
const enCentro = { empresaId, activa: centro };
const ambas = { ...enCentro, sedes: [centro, playa] };
const [SIN_PERMISO, SIN_LLAVE, REPETIDO, FUERA_DE_RANGO] = ['42501', '23503', '23505', '23514'];
const ROLES = ['gesthor_app', 'gesthor_worker', 'gesthor_lectura', 'gesthor_sesion'] as const;
let admin: Llamar;
let tipoId: string;
let mio: PlanPedido;
let viejo: PlanPedido;
let vecino: PlanPedido;
let ajeno: PlanPedido;

usarIpsDesde(50);
beforeAll(async () => {
  await restaurarHoteles();
  admin = (await gerentes(1))[0]!.llamar;
  ({ tipoId } = await enVenta(admin, 1));
  mio = await conPlan(admin, { nombre: 'Con Desayuno', noReembolsable: true });
  viejo = await conPlan(admin);
  expect((await admin('POST', archivado(viejo.planId))).estado).toBe(204);
  vecino = await conPlan(await como('dueno', 'hotelA', playa));
  ajeno = await conPlan(await como('dueno', 'hotelB'));
  // La política que cita toda reserva: la fija la primera venta.
  const { json } = await admin('GET', '/api/v1/politicas');
  const cuerpo = Object.fromEntries(
    'horaEntrada horaSalida diasCancelacionGratis recibeNinos recibeMascotas version'
      .split(' ')
      .map((c) => [c, json![c]]),
  );
  const r = await admin('PUT', '/api/v1/politicas', { ...cuerpo, recibeMascotas: true });
  expect(r.estado, r.texto).toBe(200);
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

const INSERTAR = `INSERT INTO public.planes (empresa_id, sede_id, id, nombre, suplemento, descuento, no_reembolsable)
                  VALUES ($1, $2, $3, $4, $5, $6, false)`;
const fila = (cambios: Record<string, unknown> = {}) =>
  Object.values({
    ...{ empresa: empresaId, sede: centro, id: randomUUID() },
    ...{ nombre: `Plan ${randomUUID().slice(0, 8)}`, suplemento: '20000', descuento: 10 },
    ...cambios,
  });

describe('permisos sobre planes', () => {
  it('lo prometido no se reescribe y nada se borra ni se desprotege, con ningún rol', () =>
    sinTocar(async () => {
      for (const rol of ROLES)
        for (const sql of [
          "UPDATE public.planes SET nombre = 'Otro'",
          'UPDATE public.planes SET no_reembolsable = false',
          'UPDATE public.planes SET no_reembolsable = no_reembolsable, descuento = 5',
          'UPDATE public.planes SET id = gen_random_uuid()',
          'UPDATE public.planes SET sede_id = sede_id',
          'UPDATE public.planes SET empresa_id = empresa_id',
          'DELETE FROM public.planes',
          'TRUNCATE public.planes CASCADE',
          'DROP POLICY archivar_una_vez ON public.planes',
          'ALTER TABLE public.planes DISABLE ROW LEVEL SECURITY',
          'ALTER TABLE public.planes DROP CONSTRAINT planes_descuento',
          'UPDATE public.reservas SET plan_id = NULL',
          'UPDATE public.reservas SET no_reembolsable_desde = NULL',
        ])
          expect(await resultadoSql(enCentro, sql, [], rol), `${rol} ${sql}`).toBe(SIN_PERMISO);
      for (const rol of ROLES.slice(1)) {
        expect(await resultadoSql(enCentro, 'TABLE public.planes', [], rol)).toBe(SIN_PERMISO);
        expect(await resultadoSql(enCentro, INSERTAR, fila(), rol)).toBe(SIN_PERMISO);
      }
    }));

  it('el archivado no vuelve ni cambia, tampoco con ON CONFLICT ni naciendo archivado', () =>
    sinTocar(async () => {
      for (const cambio of ['archivado = false', 'archivado = true', 'descuento = 1'])
        expect(
          await resultadoSql(enCentro, `UPDATE public.planes SET ${cambio} WHERE id = $1`, [
            viejo.planId,
          ]),
          cambio,
        ).toBe(0);
      const cola = (set: string) => `${INSERTAR} ON CONFLICT (empresa_id, id) DO UPDATE SET ${set}`;
      const suyo = fila({ id: viejo.planId });
      expect(await resultadoSql(enCentro, cola('archivado = false'), suyo)).toBe(SIN_PERMISO);
      expect(await resultadoSql(enCentro, cola('nombre = excluded.nombre'), suyo)).toBe(
        SIN_PERMISO,
      );
      const nace = `INSERT INTO public.planes (empresa_id, sede_id, id, nombre, descuento, no_reembolsable, archivado)
                    VALUES ($1, $2, $3, 'Nace', 5, false, true)`;
      expect(await resultadoSql(enCentro, nace, [empresaId, centro, randomUUID()])).toBe(
        SIN_PERMISO,
      );
    }));
});

describe('aislamiento', () => {
  it('cada contexto lee y cambia solo lo suyo', async () => {
    const LEER = 'SELECT 1 FROM public.planes';
    expect(await resultadoSql(enCentro, LEER)).toBe(2);
    expect(await resultadoSql(ambas, LEER)).toBe(3);
    for (const c of [{}, { empresaId }, { empresaId: hotelB.empresaId, activa: centro }])
      expect(await resultadoSql(c, LEER), JSON.stringify(c)).toBe(0);
    await sinTocar(async () => {
      for (const { planId } of [vecino, ajeno])
        for (const cambio of ['descuento = 50', 'archivado = true'])
          expect(
            await resultadoSql(ambas, `UPDATE public.planes SET ${cambio} WHERE id = $1`, [planId]),
          ).toBe(0);
      for (const cambios of [{ sede: playa }, { empresa: hotelB.empresaId, sede: hotelB.sedeId }])
        expect(await resultadoSql(ambas, INSERTAR, fila(cambios))).toBe(SIN_PERMISO);
      expect(await resultadoSql(enCentro, INSERTAR, fila({ id: vecino.planId }))).toBe(REPETIDO);
    });
  });

  it('valores imposibles y nombres repetidos: la base los rechaza', () =>
    sinTocar(async () => {
      for (const cambios of [
        ...['-1000', '0', '999', '1000.50', '1000001', 'NaN'].map((suplemento) => ({ suplemento })),
        ...[-10, 0, 51, 100].map((descuento) => ({ descuento })),
        { suplemento: null, descuento: null },
        { nombre: 'x' },
        { nombre: 'x'.repeat(41) },
      ])
        expect(await resultadoSql(enCentro, INSERTAR, fila(cambios)), JSON.stringify(cambios)).toBe(
          FUERA_DE_RANGO,
        );
      expect(await resultadoSql(enCentro, INSERTAR, fila({ nombre: 'CON DESAYUNO' }))).toBe(
        REPETIDO,
      );
    }));
});

describe('la reserva y su plan', () => {
  const RESERVA = `INSERT INTO public.reservas (empresa_id, sede_id, id, numero, tipo_id, personas, politica,
                     plan_id, no_reembolsable_desde) VALUES ($1, $2, $3, 5000, $4, 2, 1, $5, $6)`;
  const conSuPlan = (planId: string | null, desde: string | null = null) => [
    ...[empresaId, centro, randomUUID(), tipoId],
    ...[planId, desde],
  ];

  it('no cita un plan de otra sede, de otra empresa o inventado, ni una condición sin plan', () =>
    sinVender(async () => {
      for (const id of [vecino.planId, ajeno.planId, randomUUID()])
        expect(await resultadoSql(ambas, RESERVA, conSuPlan(id)), id).toBe(SIN_LLAVE);
      expect(await resultadoSql(enCentro, RESERVA, conSuPlan(null, '2027-01-01'))).toBe(
        FUERA_DE_RANGO,
      );
      // Control: con el plan propio la fila sí entraría; se deshace a propósito con una división por cero.
      const valida = `WITH r AS (${RESERVA} RETURNING numero) SELECT 1 / (numero - 5000) FROM r`;
      // La base no compara la condición con la del plan (tampoco la penalidad con el total): lo cuida el caso de uso.
      for (const desde of ['2027-01-01', null])
        expect(await resultadoSql(enCentro, valida, conSuPlan(mio.planId, desde))).toBe('22012');
    }));
});
