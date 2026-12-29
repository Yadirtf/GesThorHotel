import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { conectarComoApp } from '../integracion/rls/conexion-como-app';
import { archivar, reactivar } from './apoyo-companias';
import { comoRol, resultadoSql } from './apoyo-disponibilidad';
import { cajasAbiertas } from './apoyo-folios';
import type { Llamar } from './apoyo-invitaciones';
import {
  ANOTAR,
  deudaEn,
  deudora,
  fiarle,
  inversoDe,
  pagoDe,
  pagosDe,
  retenido,
} from './apoyo-pagos-compania';
import { despedir } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { limpiarTraslados, conRoles, hotelListo, niega, sinFuga } from './apoyo-traslados';
import { usarIpsDesde } from './cliente';

/** «En ninguna sede queda saldo a favor, ni debe una archivada: lo exige la base» (ADR-0034, puntos 4 y 6). */
const { empresaId, sedeId: centro, sedeSinRol: playa } = inject('entorno').hotelA;
let ana: Awaited<ReturnType<typeof conRoles>>;
let dueno: Llamar;
let aqui: string;
let alla: string;
const enCentro = (sedes: readonly string[] = [centro]) => ({
  ...{ empresaId, activa: centro, sedes, usuario: ana.cuentaId },
});
/** Restricción con que se rechaza, o las filas que tocó. */
const anotar = (compania: string, cambios = {}, sedes?: readonly string[]) =>
  comoRol(
    enCentro(sedes),
    async (c) => (await c.query(ANOTAR, pagoDe(compania, cambios))).rowCount,
  ).catch((e: { constraint?: string; code?: string }) => e.constraint ?? e.code);

usarIpsDesde(36608);
beforeAll(async () => {
  await limpiarTraslados();
  dueno = await como('dueno');
  ana = await conRoles('recepcion', 'recepcion');
  aqui = await (await hotelListo(dueno, 1)).reservada(ana.llamar);
  const h = await hotelListo(await como('dueno', 'hotelA', playa), 1);
  alla = await h.reservada(ana.enOtra);
  for (const reserva of [aqui, alla]) await cajasAbiertas(reserva);
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
});

describe('saldo a favor', () => {
  it('un peso de más, sumando pagos y retenciones, o contando lo de otra sede: no entra', async () => {
    const empresa = await deudora(aqui, '1000');
    await fiarle(empresa, alla, '5000');
    for (const sedes of [[centro], [centro, playa]]) {
      expect(await anotar(empresa, { monto: '1001' }, sedes)).toBe('companias_saldo_a_favor');
      expect(await anotar(empresa, retenido({ monto: '6000' }), sedes)).toBe(
        'companias_saldo_a_favor',
      );
    }
    expect(await anotar(empresa, { monto: '900' })).toBe(1);
    expect(await anotar(empresa, retenido({ monto: '100' }))).toBe(1);
    expect(await anotar(empresa, retenido({ monto: '1' }))).toBe('companias_saldo_a_favor');
    expect([await deudaEn(empresa, centro), await deudaEn(empresa, playa)]).toEqual([0, 5000]);
  });

  it('varios renglones en una sola sentencia tampoco lo pasan', async () => {
    const empresa = await deudora(aqui, '1000');
    const dos = `INSERT INTO public.pagos_compania (empresa_id, sede_id, id, compania_id, monto, retencion)
      SELECT $1::uuid, $2::uuid, gen_random_uuid(), $3::uuid, 600, 'reteica' FROM generate_series(1, 2)`;
    expect(await resultadoSql(enCentro(), dos, [empresaId, centro, empresa])).toBe('23503');
    expect(await deudaEn(empresa, centro)).toBe(1000);
  });

  it('con un contexto que no ve la sede donde escribe, tampoco', async () => {
    for (const sedes of [[], [playa], [randomUUID()]]) {
      const empresa = await deudora(aqui, '1000');
      await anotar(empresa, retenido({ monto: '900000' }), sedes);
      expect
        .soft(await deudaEn(empresa, centro), `sedes ${sedes.join()}`)
        .toBeGreaterThanOrEqual(0);
    }
  });

  it('dos transacciones con una foto vieja (repeatable read) tampoco', async () => {
    const empresa = await deudora(aqui, '1000');
    const app = conectarComoApp();
    const [uno, dos] = [await app.pool.connect(), await app.pool.connect()];
    try {
      for (const c of [uno, dos]) {
        await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
        await c.query(
          `SELECT set_config('app.empresa_id', $1, true), set_config('app.sede_id', $2, true),
                  set_config('app.sedes', $2, true), set_config('app.usuario_id', $3, true)`,
          [empresaId, centro, ana.cuentaId],
        );
        await c.query('SELECT 1 FROM public.companias');
      }
      // Rechazar cualquiera de las dos vale; dejar entrar ambas, no.
      for (const c of [uno, dos])
        await c.query(ANOTAR, pagoDe(empresa, retenido({ monto: '1000' }))).then(
          () => c.query('COMMIT'),
          () => c.query('ROLLBACK'),
        );
    } finally {
      uno.release();
      dos.release();
      await app.pool.end();
    }
    expect(await deudaEn(empresa, centro)).toBeGreaterThanOrEqual(0);
  });
});

describe('lo retenido', () => {
  const EXCESO = 'companias_retencion_excesiva';
  it('no pasa del 15 % sumando los tres impuestos, ni deshaciendo después una cuenta', async () => {
    const empresa = await deudora(aqui, '1000');
    expect(await anotar(empresa, retenido({ monto: '151' }))).toBe(EXCESO);
    await fiarle(empresa, aqui, '1000');
    expect(await anotar(empresa, retenido({ monto: '300' }))).toBe(1);
    expect(await anotar(empresa, retenido({ monto: '1', retencion: 'reteiva' }))).toBe(EXCESO);
    const deshacer = `INSERT INTO public.traslados_folio
      (empresa_id, sede_id, id, reserva_id, cuenta, compania_id, monto, plazo_dias, anula_id, motivo)
      SELECT empresa_id, sede_id, gen_random_uuid(), reserva_id, cuenta, compania_id, -monto, plazo_dias, id,
             'empresa-no-acepta' FROM public.traslados_folio WHERE compania_id = $1 AND anula_id IS NULL LIMIT 1`;
    expect(await resultadoSql(enCentro(), deshacer, [empresa])).toBe('23503');
    const retuvo = (await pagosDe(empresa))[0]!.id;
    expect(await anotar(empresa, inversoDe(retuvo, '300'))).toBe(1);
    expect(await resultadoSql(enCentro(), deshacer, [empresa])).toBe(1);
  });
});

describe('archivada', () => {
  it('con algo por pagar no se archiva; pagada sí, y entonces anular la dejaría debiendo', async () => {
    const empresa = await deudora(aqui, '1000');
    const [id, retencion] = [randomUUID(), randomUUID()];
    await anotar(empresa, { id, monto: '999' });
    niega(await dueno('POST', archivar(empresa)), 409, 'compania.con_saldo');
    await anotar(empresa, retenido({ id: retencion, monto: '1' }));
    sinFuga(await dueno('POST', archivar(empresa)), 204, 'archivar');
    for (const con of [inversoDe(id, '999'), inversoDe(retencion, '1')])
      for (const sedes of [[centro], [centro, playa]])
        expect(await anotar(empresa, con, sedes)).toBe('companias_archivada_debe');
    expect(await deudaEn(empresa, centro)).toBe(0);
    sinFuga(await dueno('POST', reactivar(empresa)), 204, 'reactivar');
    expect(await anotar(empresa, inversoDe(id, '999'))).toBe(1);
    expect(await deudaEn(empresa, centro)).toBe(999);
  });

  it('lo que debe en una sede que quien archiva no ve también cuenta', async () => {
    const empresa = await deudora(aqui, '1000');
    await fiarle(empresa, alla, '1');
    await anotar(empresa, { monto: '1000' });
    const jefa = await conRoles('administrador');
    niega(await jefa.llamar('POST', archivar(empresa)), 409, 'compania.con_saldo');
  });
});
