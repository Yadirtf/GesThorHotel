import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearEjecutorIdentidad } from '../../src/compartido/infraestructura/base-datos/ejecutor-identidad';
import type { EjecutorEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutor-empresa';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { CambiarEquipo } from '../../src/modulos/empresas/aplicacion/cambiar-equipo';
import { ConsultarEquipo } from '../../src/modulos/empresas/aplicacion/consultar-equipo';
import { ResolverAcceso } from '../../src/modulos/empresas/aplicacion/resolver-acceso';
import { AccesosPg } from '../../src/modulos/empresas/infraestructura/accesos-pg';
import { RepositorioEquipoPg } from '../../src/modulos/empresas/infraestructura/repositorio-equipo-pg';
import { DirectorioCuentasPg } from '../../src/modulos/identidad/infraestructura/directorio-cuentas-pg';
import { armarSesionesPg } from './apoyo-sesiones';
import { CON_CONTRASENA, sembrarMiembro } from './rls/semillas';

/** Equipo y accesos reales (#61, ADR-0013): roles por sede, dueños y baja, con RLS y gesthor_app. */
const s = armarSesionesPg();
afterAll(s.cerrarConexiones);
const accesos = new AccesosPg(crearEjecutorIdentidad(s.app));
const ejecutor: EjecutorEmpresa = { ejecutar: (ctx, t) => ejecutarEnEmpresa(s.app, ctx, t) };
const equipo = new RepositorioEquipoPg(ejecutor);
const directorio = new DirectorioCuentasPg(ejecutor);
const resolver = new ResolverAcceso(accesos);

let hotel = { empresaId: '', sedeId: '', cuentaId: '' };
let correoDueno = '';
let playa = '';
const miembroDe = async (cuentaId: string) =>
  (
    await s.admin.pool.query<{ id: string }>('SELECT id FROM miembros WHERE cuenta_id = $1', [
      cuentaId,
    ])
  ).rows[0]!.id;
const solicitanteDueno = async () => {
  const r = await resolver.ejecutar(
    { ...hotel, ...CON_CONTRASENA },
    hotel.sedeId,
    'equipo.gestionar',
  );
  if (!r.ok) throw new Error(r.error.codigo);
  return { ...hotel, acceso: r.valor };
};

beforeAll(async () => {
  const registrado = await s.registrarCuenta();
  hotel = {
    empresaId: registrado.empresaId,
    sedeId: registrado.sedeId,
    cuentaId: registrado.cuentaId,
  };
  correoDueno = registrado.correo;
  const { rows } = await s.admin.pool.query<{ id: string }>(
    `INSERT INTO sedes (empresa_id, nombre, ciudad) VALUES ($1, 'Playa', 'Santa Marta') RETURNING id`,
    [hotel.empresaId],
  );
  playa = rows[0]!.id;
});

describe('accesos y equipo en PostgreSQL', () => {
  it('el dueño entra a todas las sedes, también a una recién creada', async () => {
    const mio = await accesos.leer({ ...hotel, ...CON_CONTRASENA });
    expect(mio?.esDueno).toBe(true);
    expect(mio?.sedes.map((x) => [x.sedeId, x.rol])).toEqual([
      [hotel.sedeId, 'dueno'],
      [playa, 'dueno'],
    ]);
  });

  it('una empleada entra solo a la sede de su rol, y deja de entrar al quitárselo', async () => {
    const rosa = await sembrarMiembro(hotel.empresaId);
    const rosaMiembro = await miembroDe(rosa);
    expect(
      await accesos.leer({ cuentaId: rosa, empresaId: hotel.empresaId, ...CON_CONTRASENA }),
    ).toBeNull();
    const cambiar = new CambiarEquipo(equipo);
    const dueno = await solicitanteDueno();
    const r = await cambiar.cambiarRoles(dueno, rosaMiembro, [{ sedeId: playa, rol: 'recepcion' }]);
    expect(r.ok).toBe(true);
    const suyo = await accesos.leer({
      cuentaId: rosa,
      empresaId: hotel.empresaId,
      ...CON_CONTRASENA,
    });
    expect(suyo?.sedes.map((x) => [x.sedeId, x.rol])).toEqual([[playa, 'recepcion']]);
    await cambiar.cambiarRoles(dueno, rosaMiembro, []);
    expect(
      await accesos.leer({ cuentaId: rosa, empresaId: hotel.empresaId, ...CON_CONTRASENA }),
    ).toBeNull();
    const eventos = await s.admin.pool.query<{ tipo: string; carga: string }>(
      `SELECT tipo, carga::text FROM plataforma.outbox WHERE empresa_id = $1 AND tipo LIKE 'empresas.roles%'`,
      [hotel.empresaId],
    );
    expect(eventos.rows).toHaveLength(2);
    expect(eventos.rows.map((e) => e.carga).join()).not.toMatch(/@/);
  });

  it('otra empresa no resuelve accesos ni ve este equipo', async () => {
    const otro = await s.registrarCuenta();
    expect(
      await accesos.leer({
        cuentaId: hotel.cuentaId,
        empresaId: otro.empresaId,
        ...CON_CONTRASENA,
      }),
    ).toBeNull();
    const r = await resolver.ejecutar(
      { cuentaId: otro.cuentaId, empresaId: otro.empresaId, ...CON_CONTRASENA },
      hotel.sedeId,
      'equipo.ver',
    );
    expect(r.ok ? 'ok' : r.error.codigo).toBe('acceso.denegado');
  });

  it('la lista trae nombre y correo solo de su equipo', async () => {
    const lista = await new ConsultarEquipo(equipo, directorio).ejecutar(await solicitanteDueno());
    expect(lista.find((m) => m.esDueno)).toMatchObject({
      nombre: 'Ana Gómez',
      correo: correoDueno,
    });
    expect(lista.every((m) => m.correo?.endsWith('@gesthor.test'))).toBe(true);
  });

  it('dos dueños que se quitan el rol a la vez: uno gana y siempre queda un dueño', async () => {
    const luisa = await sembrarMiembro(hotel.empresaId, { esDueno: true });
    const cambiar = new CambiarEquipo(equipo);
    const dueno = await solicitanteDueno();
    const r2 = await resolver.ejecutar(
      { cuentaId: luisa, empresaId: hotel.empresaId, ...CON_CONTRASENA },
      hotel.sedeId,
      'equipo.gestionar',
    );
    if (!r2.ok) throw new Error(r2.error.codigo);
    const comoLuisa = { cuentaId: luisa, empresaId: hotel.empresaId, acceso: r2.valor };
    const [a, b] = await Promise.all([
      cambiar.cambiarDueno(dueno, await miembroDe(luisa), false),
      cambiar.cambiarDueno(comoLuisa, await miembroDe(hotel.cuentaId), false),
    ]);
    expect([a, b].filter((x) => x.ok)).toHaveLength(1);
    // El perdedor se relee bajo el bloqueo: ya no es dueño, así que no puede quitar a nadie.
    expect([a, b].map((x) => (x.ok ? 'ok' : x.error.codigo)).sort()).toEqual([
      'equipo.rol_no_permitido',
      'ok',
    ]);
    const { rows } = await s.admin.pool.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM miembros WHERE empresa_id = $1 AND es_dueno AND estado = 'activo'`,
      [hotel.empresaId],
    );
    expect(rows[0]?.n).toBe(1);
  });
});
