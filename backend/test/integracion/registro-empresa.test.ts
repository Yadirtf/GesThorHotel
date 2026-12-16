import { randomInt, randomUUID } from 'node:crypto';
import { Nit } from '@gesthor/dominio';
import { sql } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import type { EjecutorEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutor-empresa';
import type { EmpresaYSede } from '../../src/modulos/empresas/dominio/solicitud-registro';
import { RepositorioRegistroPg } from '../../src/modulos/empresas/infraestructura/repositorio-registro-pg';
import { conectarBasePrueba } from './base-datos-prueba';
import { conectarComoApp, contexto } from './rls/conexion-como-app';
import { HASH_DE_PRUEBA } from './rls/semillas';

/** El registro real (#58) contra PostgreSQL, como gesthor_app y con RLS. */
const app = conectarComoApp();
const admin = conectarBasePrueba();
afterAll(() => Promise.all([app.pool.end(), admin.pool.end()]));

const ejecutor: EjecutorEmpresa = {
  ejecutar: (ctx, trabajo) => ejecutarEnEmpresa(app, ctx, trabajo),
};
const repositorio = new RepositorioRegistroPg(ejecutor);

const empresaNueva = (): EmpresaYSede => {
  const nit = Nit.deTexto(String(randomInt(100_000_000, 999_999_999)));
  if (!nit.ok) throw new Error('NIT');
  return {
    nit: nit.valor,
    razonSocial: 'Hotel Prueba SAS',
    nombreSede: 'Centro',
    municipioCodigo: '76001',
    ciudad: 'Santiago de Cali, Valle del Cauca',
  };
};
const duenoNuevo = () => ({
  correo: `dueno-${randomUUID()}@gesthor.test`,
  nombre: 'Dueña',
  hash: HASH_DE_PRUEBA,
});
const contar = async (consulta: string, valor: string) =>
  (await admin.pool.query<{ n: number }>(consulta, [valor])).rows[0]!.n;

describe('registro de empresa en PostgreSQL', () => {
  it('crea cuenta, empresa, sede, miembro dueño, reserva del NIT y pertenencia', async () => {
    const empresa = empresaNueva();
    const r = await repositorio.guardar(empresa, duenoNuevo());
    if (!r.ok) throw new Error(r.error.mensaje);
    const { empresaId, sedeId, cuentaId } = r.valor;
    const { rows } = await admin.pool.query(
      `SELECT (SELECT count(*)::int FROM empresas WHERE empresa_id = $1 AND nit = $4) AS empresas,
              (SELECT count(*)::int FROM sedes WHERE empresa_id = $1 AND id = $2 AND municipio_codigo = '76001') AS sedes,
              (SELECT count(*)::int FROM miembros WHERE empresa_id = $1 AND cuenta_id = $3 AND es_dueno) AS duenos,
              (SELECT count(*)::int FROM plataforma.cuentas WHERE id = $3 AND estado = 'sin-verificar') AS cuentas,
              (SELECT count(*)::int FROM plataforma.nits_registrados WHERE empresa_id = $1) AS nits,
              (SELECT count(*)::int FROM plataforma.pertenencias WHERE cuenta_id = $3 AND empresa_id = $1) AS pertenencias`,
      [empresaId, sedeId, cuentaId, empresa.nit.base],
    );
    expect(
      await contar(
        `SELECT count(*)::int AS n FROM plataforma.outbox
          WHERE tipo = 'empresas.empresa-registrada' AND carga->>'cuentaId' = $1`,
        cuentaId,
      ),
    ).toBe(1);
    expect(rows[0]).toEqual({
      empresas: 1,
      sedes: 1,
      duenos: 1,
      cuentas: 1,
      nits: 1,
      pertenencias: 1,
    });
  });

  it('un NIT repetido se rechaza y no deja la cuenta nueva a medias', async () => {
    const empresa = empresaNueva();
    expect((await repositorio.guardar(empresa, duenoNuevo())).ok).toBe(true);
    const segundo = duenoNuevo();
    const r = await repositorio.guardar(empresa, segundo);
    expect(r).toMatchObject({ ok: false, error: { codigo: 'registro.nit_registrado' } });
    expect(
      await contar(
        'SELECT count(*)::int AS n FROM plataforma.cuentas WHERE correo = $1',
        segundo.correo,
      ),
    ).toBe(0);
  });

  it('un correo repetido se rechaza y no reserva el NIT', async () => {
    const dueno = duenoNuevo();
    expect((await repositorio.guardar(empresaNueva(), dueno)).ok).toBe(true);
    const otra = empresaNueva();
    const r = await repositorio.guardar(otra, {
      ...dueno,
      correo: dueno.correo.toUpperCase().toLowerCase(),
    });
    expect(r).toMatchObject({ ok: false, error: { codigo: 'registro.correo_registrado' } });
    expect(
      await contar(
        'SELECT count(*)::int AS n FROM plataforma.nits_registrados WHERE nit = $1',
        otra.nit.base,
      ),
    ).toBe(0);
  });

  it('gesthor_app no crea cuentas sueltas ni para otro usuario que el del contexto', async () => {
    const crear = (id: string) =>
      sql`SELECT plataforma.crear_cuenta(${id}::uuid, ${`x-${randomUUID()}@gesthor.test`}, 'X', ${HASH_DE_PRUEBA})`;
    await expect(app.db.execute(crear(randomUUID()))).rejects.toMatchObject({
      cause: { code: '42501' },
    });
    const ctx = contexto(randomUUID(), randomUUID());
    await expect(
      ejecutarEnEmpresa(app, ctx, (tx) => tx.execute(crear(randomUUID()))),
    ).rejects.toMatchObject({
      cause: { code: '42501' },
    });
  });

  it('una cuenta sin empresa no se confirma, aunque sea la del usuario del contexto', async () => {
    const usuarioId = randomUUID();
    const ctx = { ...contexto(randomUUID(), randomUUID()), usuarioId };
    const correo = `suelta-${randomUUID()}@gesthor.test`;
    await expect(
      ejecutarEnEmpresa(app, ctx, (tx) =>
        tx.execute(
          sql`SELECT plataforma.crear_cuenta(${usuarioId}::uuid, ${correo}, 'Suelta', ${HASH_DE_PRUEBA})`,
        ),
      ),
    ).rejects.toMatchObject({ cause: { code: '42501' } });
    expect(
      await contar('SELECT count(*)::int AS n FROM plataforma.cuentas WHERE correo = $1', correo),
    ).toBe(0);
  });

  it('gesthor_app no lee las tablas de identidad', async () => {
    for (const tabla of ['cuentas', 'nits_registrados', 'pertenencias']) {
      await expect(app.pool.query(`SELECT 1 FROM plataforma.${tabla}`)).rejects.toMatchObject({
        code: '42501',
      });
    }
  });
});
