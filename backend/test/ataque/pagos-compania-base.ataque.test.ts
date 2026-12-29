import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { comoRol, resultadoSql } from './apoyo-disponibilidad';
import { cajasAbiertas } from './apoyo-folios';
import { ANOTAR, deudora, pagoDe, retenido, sinPagar } from './apoyo-pagos-compania';
import { despedir } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { limpiarTraslados, conRoles, hotelListo } from './apoyo-traslados';
import { usarIpsDesde } from './cliente';

/** Con las credenciales de la API robadas (#101, 0056): qué deja hacer la base sobre lo que pagan las empresas. */
const { hotelA, hotelB } = inject('entorno');
const { empresaId, sedeId: centro, sedeSinRol: playa } = hotelA;
const SIN_PERMISO = '42501';
const SIN_LLAVE = '23503';
const FUERA = '23514';
const REPETIDA = '23505';
let ana: Awaited<ReturnType<typeof conRoles>>;
let deudaA: string;
let deudaB: string;
let deudaPlaya: string;
let vivo: string;
const de = (usuario: string, activa = centro, sedes = [activa]) => ({
  ...{ empresaId, activa, sedes, usuario },
});

usarIpsDesde(36352);
beforeAll(async () => {
  await limpiarTraslados();
  ana = await conRoles('recepcion', 'recepcion');
  const [aqui, alla, otro] = [
    ...[await como('dueno'), await como('dueno', 'hotelA', playa), await como('dueno', 'hotelB')],
  ] as const;
  const enCentro = await (await hotelListo(aqui, 1)).reservada(ana.llamar);
  const enPlaya = await (await hotelListo(alla, 1)).reservada(ana.enOtra);
  const enB = await (await hotelListo(otro, 1)).reservada(otro);
  for (const reserva of [enCentro, enPlaya, enB]) await cajasAbiertas(reserva);
  deudaA = await deudora(enCentro, '100000');
  deudaPlaya = await deudora(enPlaya, '100000');
  deudaB = await deudora(enB, '100000', 'hotelB');
  vivo = randomUUID();
  await comoRol(de(ana.cuentaId), (c) => c.query(ANOTAR, pagoDe(deudaA, { id: vivo })));
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
});

describe('permisos', () => {
  it('cambiar, borrar, vaciar, apagar lo que cuida o poner autor, caja y hora: ningún rol puede', async () => {
    const cambios = await sinPagar(async () => {
      for (const rol of ['gesthor_app', 'gesthor_worker', 'gesthor_lectura', 'gesthor_sesion'])
        for (const sql of [
          ...[
            'monto = 1',
            'id = id',
            'turno_id = NULL',
            'registrado_por = id',
            'motivo = NULL',
          ].map((c) => `UPDATE public.pagos_compania SET ${c}`),
          ...['turno_id', 'registrado_por'].map(
            (c) => `INSERT INTO public.pagos_compania (${c}) VALUES (gen_random_uuid())`,
          ),
          'INSERT INTO public.pagos_compania (registrado_en) VALUES (now())',
          'INSERT INTO public.pagos_compania DEFAULT VALUES',
          `INSERT INTO public.pagos_compania (id) VALUES ('${vivo}')
             ON CONFLICT (empresa_id, id) DO UPDATE SET monto = 1`,
          'DELETE FROM public.pagos_compania',
          'TRUNCATE public.pagos_compania CASCADE',
          'DROP TABLE public.pagos_compania CASCADE',
          'DROP POLICY aislamiento ON public.pagos_compania',
          'ALTER TABLE public.pagos_compania DISABLE TRIGGER ALL',
          'ALTER TABLE public.pagos_compania NO FORCE ROW LEVEL SECURITY',
          'ALTER VIEW public.deudas_compania SET (security_invoker = false)',
          'DELETE FROM public.deudas_compania',
          'CREATE OR REPLACE VIEW public.deudas_compania AS SELECT 1',
          'DROP FUNCTION public.deuda_de_compania_valida() CASCADE',
          'SELECT public.deuda_de_compania_valida()',
          'SELECT public.pago_de_compania_en_su_caja()',
          'SELECT * FROM public.pagos_compania FOR UPDATE',
        ])
          expect([SIN_PERMISO, '55000', FUERA, '23502'], `${rol} ${sql}`).toContain(
            await resultadoSql(de(ana.cuentaId), sql, [], rol),
          );
    });
    expect(cambios).toBe(0);
  });

  it('los demás roles ni leen ni anotan', async () => {
    for (const rol of ['gesthor_worker', 'gesthor_lectura', 'gesthor_sesion'])
      for (const [sql, valores] of [
        ['TABLE public.pagos_compania', []],
        ['TABLE public.deudas_compania', []],
        [ANOTAR, pagoDe(deudaA)],
      ] as const)
        expect(await resultadoSql(de(ana.cuentaId), sql, [...valores], rol), rol).toBe(SIN_PERMISO);
  });
});

describe('aislamiento', () => {
  it('cada contexto ve lo suyo, también en la vista', async () => {
    const deB = { empresaId: hotelB.empresaId, activa: hotelB.sedeId, usuario: ana.cuentaId };
    for (const [contexto, pagos, deudas] of [
      [{}, 0, 0],
      [{ empresaId }, 0, 0],
      [de(ana.cuentaId), 1, 2],
      [de(ana.cuentaId, playa), 0, 1],
      [de(ana.cuentaId, centro, [centro, playa]), 1, 3],
      [deB, 0, 1],
      [{ ...deB, activa: centro, sedes: [centro, playa] }, 0, 0],
    ] as const) {
      expect(await resultadoSql(contexto, 'SELECT 1 FROM public.pagos_compania')).toBe(pagos);
      expect(await resultadoSql(contexto, 'SELECT 1 FROM public.deudas_compania')).toBe(deudas);
    }
  });

  it('otra sede, otro hotel, una empresa ajena, un id usado o nadie que firme: no entra', async () => {
    const lasDos = de(ana.cuentaId, centro, [centro, playa]);
    const enB = { empresaId: hotelB.empresaId, sede: hotelB.sedeId };
    const cambios = await sinPagar(async () => {
      for (const [contexto, compania, con, codigos] of [
        [lasDos, deudaPlaya, { sede: playa }, [SIN_PERMISO, SIN_LLAVE]],
        [lasDos, deudaPlaya, retenido({ sede: playa }), [SIN_PERMISO]],
        [de(ana.cuentaId), deudaB, enB, [SIN_PERMISO, SIN_LLAVE]],
        [de(ana.cuentaId), deudaB, retenido(enB), [SIN_PERMISO]],
        [
          { ...enB, activa: hotelB.sedeId, usuario: ana.cuentaId },
          deudaA,
          retenido(),
          [SIN_PERMISO],
        ],
        [{}, deudaA, retenido(), [SIN_PERMISO]],
        [de(ana.cuentaId), deudaB, {}, [SIN_LLAVE]],
        // Debe en la playa, no aquí.
        [lasDos, deudaPlaya, {}, [SIN_LLAVE]],
        [de(ana.cuentaId), deudaA, { id: vivo }, [REPETIDA]],
        // Sin firma, con la de alguien de otro hotel o de nadie.
        [de(''), deudaA, {}, [SIN_LLAVE]],
        [de(''), deudaA, retenido(), ['23502']],
        [de(randomUUID()), deudaA, retenido(), [SIN_LLAVE]],
      ] as const)
        expect(codigos, JSON.stringify(con)).toContain(
          await resultadoSql(contexto, ANOTAR, pagoDe(compania, con)),
        );
    });
    expect(cambios).toBe(0);
  });
});
