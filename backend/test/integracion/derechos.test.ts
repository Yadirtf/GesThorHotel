import { randomUUID } from 'node:crypto';
import { exito } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ContextoEmpresa } from '../../src/compartido/dominio/contexto-empresa';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { CambiarDerechos } from '../../src/modulos/suscripciones/aplicacion/cambiar-derechos';
import { ConsultarDerechos } from '../../src/modulos/suscripciones/aplicacion/consultar-derechos';
import { RepositorioDerechosPg } from '../../src/modulos/suscripciones/infraestructura/repositorio-derechos-pg';
import { FUENTE } from '../unitarias/suscripciones/derechos-en-memoria';
import { conectarBasePrueba } from './base-datos-prueba';
import { conectarComoApp, contexto } from './rls/conexion-como-app';

/** Encender, apagar y consultar derechos (#64) con gesthor_app sobre PostgreSQL real. */
const app = conectarComoApp();
const admin = conectarBasePrueba();
const repositorio = new RepositorioDerechosPg({
  ejecutar: (ctx, trabajo) => ejecutarEnEmpresa(app, ctx, trabajo),
});
const cambiar = new CambiarDerechos(repositorio, FUENTE);
const consultar = new ConsultarDerechos(repositorio, { ahora: () => new Date() });
const empresaId = randomUUID();
let sede1: string;
let sede2: string;
let en1: ContextoEmpresa;
let en2: ContextoEmpresa;

beforeAll(async () => {
  await admin.pool.query(
    `INSERT INTO empresas (empresa_id, id, nit, digito_verificacion, razon_social)
     VALUES ($1, $1, $2, 0, 'Hotel de derechos')`,
    [empresaId, String(100_000_000 + Math.floor(Math.random() * 800_000_000))],
  );
});
beforeEach(async () => {
  [sede1, sede2] = [randomUUID(), randomUUID()];
  await admin.pool.query(
    `INSERT INTO sedes (empresa_id, id, nombre, ciudad) VALUES ($1, $2, gen_random_uuid(), 'Cali'), ($1, $3, gen_random_uuid(), 'Cali')`,
    [empresaId, sede1, sede2],
  );
  en1 = contexto(empresaId, sede1, [sede1, sede2]);
  en2 = contexto(empresaId, sede2, [sede1, sede2]);
});
afterAll(() => Promise.all([app.pool.end(), admin.pool.end()]));

const desde = new Date('2026-01-01T05:00:00.123Z');
const pago = (modulos: string[], pagoRef: string = randomUUID()) =>
  ({ modulos, origen: 'suscripcion', pagoRef, desde, venceEn: null }) as const;
const filas = async () =>
  (
    await admin.pool.query<{ tipo: string; modulo: string }>(
      'SELECT tipo, modulo FROM movimientos_derecho WHERE sede_id IN ($1, $2) ORDER BY id',
      [sede1, sede2],
    )
  ).rows;

describe('derechos por módulo y sede', () => {
  it('encender, consultar varias sedes y apagar: queda en solo lectura y con auditoría', async () => {
    const encendido = await cambiar.encender(en1, pago(['servicios', 'lavanderia']));
    expect(encendido.ok && encendido.valor).toHaveLength(2);
    const modulos = ['servicios', 'lavanderia', 'mantenimiento', 'nucleo'];
    const estado = await consultar.ejecutar(en1, modulos);
    expect(modulos.map((m) => estado(sede1, m))).toEqual([
      'activo',
      'activo',
      'sin-contratar',
      'activo',
    ]);
    expect(estado(sede2, 'servicios')).toBe('sin-contratar');

    const apagado = await cambiar.apagar(en1, { modulos: ['lavanderia'], motivo: 'No lo usa' });
    expect(apagado.ok).toBe(true);
    expect((await consultar.ejecutar(en1, ['lavanderia']))(sede1, 'lavanderia')).toBe(
      'solo-lectura',
    );
    const { rows } = await admin.pool.query<{ tipo: string; usuario_id: string; carga: object }>(
      'SELECT tipo, usuario_id, carga FROM plataforma.outbox WHERE sede_id = $1 ORDER BY registrado_en',
      [sede1],
    );
    expect(rows).toHaveLength(3);
    expect(rows.at(-1)).toMatchObject({
      tipo: 'suscripciones.modulo-apagado',
      usuario_id: en1.usuarioId,
      carga: { modulo: 'lavanderia', origen: 'suscripcion', venceEn: null },
    });
    expect(JSON.stringify(rows)).not.toContain('No lo usa');
  });

  it('un pago que cubre varias sedes otorga en cada una, y repetirlo no duplica', async () => {
    const peticion = pago(['servicios']);
    for (const ctx of [en1, en2, en1, en2]) {
      expect((await cambiar.encender(ctx, peticion)).ok).toBe(true);
    }
    expect(await filas()).toHaveLength(2);
  });

  it('el mismo aviso de pago a la vez otorga una sola vez', async () => {
    const peticion = pago(['servicios']);
    const r = await Promise.all([1, 2, 3, 4].map(() => cambiar.encender(en1, peticion)));
    expect(r.map((x) => (x.ok ? x.valor.length : x.error.codigo)).sort()).toEqual([0, 0, 0, 1]);
    expect(await filas()).toHaveLength(1);
  });

  it('apagar una dependencia mientras se enciende quien la necesita: gana uno, nunca quedan rotos', async () => {
    for (let vuelta = 0; vuelta < 10; vuelta += 1) {
      const sede = randomUUID();
      await admin.pool.query(
        `INSERT INTO sedes (empresa_id, id, nombre, ciudad) VALUES ($1, $2, gen_random_uuid(), 'Cali')`,
        [empresaId, sede],
      );
      const ctx = contexto(empresaId, sede);
      await cambiar.encender(ctx, pago(['servicios']));
      const [alta, baja] = await Promise.all([
        cambiar.encender(ctx, pago(['lavanderia'])),
        cambiar.apagar(ctx, { modulos: ['servicios'], motivo: 'Carrera' }),
      ]);
      expect([alta.ok, baja.ok].filter(Boolean)).toHaveLength(1);
      const estado = await consultar.ejecutar(ctx, ['servicios', 'lavanderia']);
      if (estado(sede, 'lavanderia') === 'activo') expect(estado(sede, 'servicios')).toBe('activo');
    }
  });

  it('la bitácora guarda el motivo y quién apagó', async () => {
    await cambiar.encender(en1, pago(['servicios']));
    await cambiar.apagar(en1, { modulos: ['servicios'], motivo: ' No lo usa ' });
    const { rows } = await admin.pool.query(
      `SELECT motivo, actor_id, vence_en, pago_ref FROM movimientos_derecho
        WHERE sede_id = $1 AND tipo = 'revocar'`,
      [sede1],
    );
    expect(rows).toEqual([
      { motivo: 'No lo usa', actor_id: en1.usuarioId, vence_en: null, pago_ref: null },
    ]);
  });

  it('si falla el evento, tampoco queda el movimiento', async () => {
    const fallido = repositorio.cambiar(en1, async (c) => {
      await c.agregar([
        {
          modulo: 'servicios',
          tipo: 'otorgar',
          origen: 'suscripcion',
          desde,
          venceEn: null,
          motivo: null,
          pagoRef: 'pago-fallido',
          solicitudId: null,
        },
      ]);
      await c.registrar([{ tipo: null as never, ocurridoEn: c.ahora, carga: {} }]);
      return exito(null);
    });
    await expect(fallido).rejects.toMatchObject({ cause: { code: '23502' } });
    expect(await filas()).toEqual([]);
  });

  it('la consulta de la guarda usa el índice por módulo', async () => {
    await admin.pool.query(
      `INSERT INTO movimientos_derecho (empresa_id, sede_id, modulo, tipo, origen, desde, pago_ref, actor_id)
       SELECT $1, $2, 'mod-' || n % 20, 'otorgar', 'suscripcion', now(), 'carga-' || n, $1
         FROM generate_series(1, 5000) n`,
      [empresaId, sede2],
    );
    await admin.pool.query('ANALYZE movimientos_derecho');
    const plan = await ejecutarEnEmpresa(app, en1, async (tx) => {
      const { rows } = await tx.execute(sql`EXPLAIN (ANALYZE, BUFFERS)
        SELECT sede_id, modulo, tipo, origen, desde, vence_en, pago_ref FROM movimientos_derecho
         WHERE empresa_id = public.app_empresa_id() AND sede_id = ANY (public.app_sedes())
           AND modulo IN ('mod-3') ORDER BY id`);
      return rows.map((r) => Object.values(r)[0]).join('\n');
    });
    expect(plan).toContain('movimientos_derecho_por_modulo');
  });
});
