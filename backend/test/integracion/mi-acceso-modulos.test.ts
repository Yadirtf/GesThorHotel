import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MODULO_DE_PERMISO } from '../../src/compartido/dominio/permisos';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { ConsultarMiAcceso } from '../../src/modulos/empresas/aplicacion/consultar-mi-acceso';
import { ConsultarDerechos } from '../../src/modulos/suscripciones/aplicacion/consultar-derechos';
import { RepositorioDerechosPg } from '../../src/modulos/suscripciones/infraestructura/repositorio-derechos-pg';
import { conectarBasePrueba } from './base-datos-prueba';
import { conectarComoApp } from './rls/conexion-como-app';
import { CON_CONTRASENA } from './rls/semillas';

/** Los módulos de mi acceso (#68) con gesthor_app y RLS: cada empresa y cada sede ven solo lo suyo. */
const app = conectarComoApp();
const admin = conectarBasePrueba();
const derechos = new ConsultarDerechos(
  new RepositorioDerechosPg({
    ejecutar: (ctx, trabajo) => ejecutarEnEmpresa(app, ctx, trabajo),
  }),
  { ahora: () => new Date() },
);
const MAPA = { ...MODULO_DE_PERMISO, 'huespedes.gestionar': 'servicios' };
const nueva = () => ({ empresaId: randomUUID(), centro: randomUUID(), playa: randomUUID() });
const [mia, ajena] = [nueva(), nueva()];

beforeAll(async () => {
  for (const { empresaId, centro, playa } of [mia, ajena]) {
    await admin.pool.query(
      `INSERT INTO empresas (empresa_id, id, nit, digito_verificacion, razon_social)
       VALUES ($1, $1, $2, 0, 'Hotel del menú')`,
      [empresaId, String(100_000_000 + Math.floor(Math.random() * 800_000_000))],
    );
    await admin.pool.query(
      `INSERT INTO sedes (empresa_id, id, nombre, ciudad) VALUES ($1, $2, 'Centro', 'Cali'), ($1, $3, 'Playa', 'Cali')`,
      [empresaId, centro, playa],
    );
  }
  await admin.pool.query(
    `INSERT INTO movimientos_derecho (empresa_id, sede_id, modulo, tipo, origen, desde, pago_ref, actor_id)
     VALUES ($1, $2, 'servicios', 'otorgar', 'suscripcion', now() - interval '1 day', gen_random_uuid()::text, gen_random_uuid())`,
    [mia.empresaId, mia.playa],
  );
});
afterAll(() => Promise.all([app.pool.end(), admin.pool.end()]));

const modulosDe = async (empresaId: string, sedes: readonly string[]) => {
  const consultar = new ConsultarMiAcceso(
    {
      leer: () =>
        Promise.resolve({
          miembroId: randomUUID(),
          esDueno: true,
          sedes: sedes.map((sedeId) => ({ sedeId, nombre: 'Sede', rol: 'dueno' as const })),
        }),
    },
    derechos,
    MAPA,
  );
  const mio = await consultar.ejecutar({ cuentaId: randomUUID(), empresaId, ...CON_CONTRASENA });
  return mio.sedes.map((s) => s.modulos);
};

describe('mi acceso con módulos en PostgreSQL', () => {
  it('lee todas sus sedes a la vez, aunque la contratada no sea la primera', async () => {
    expect(await modulosDe(mia.empresaId, [mia.centro, mia.playa])).toEqual([
      [],
      [{ codigo: 'servicios', estado: 'activo' }],
    ]);
  });

  it('otra empresa no ve el módulo ni pidiendo esa sede', async () => {
    expect(await modulosDe(ajena.empresaId, [ajena.centro, mia.playa])).toEqual([[], []]);
  });
});
