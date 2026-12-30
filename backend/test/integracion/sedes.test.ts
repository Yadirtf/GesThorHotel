import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearEjecutorIdentidad } from '../../src/compartido/infraestructura/base-datos/ejecutor-identidad';
import type { EjecutorEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutor-empresa';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { CambiarEquipo } from '../../src/modulos/empresas/aplicacion/cambiar-equipo';
import { GestionarSedes } from '../../src/modulos/empresas/aplicacion/gestionar-sedes';
import { ResolverAcceso } from '../../src/modulos/empresas/aplicacion/resolver-acceso';
import { AccesosPg } from '../../src/modulos/empresas/infraestructura/accesos-pg';
import { RepositorioEquipoPg } from '../../src/modulos/empresas/infraestructura/repositorio-equipo-pg';
import { RepositorioSedesPg } from '../../src/modulos/empresas/infraestructura/repositorio-sedes-pg';
import { armarSesionesPg } from './apoyo-sesiones';
import { CON_CONTRASENA, sembrarMiembro } from './rls/semillas';

/** Sedes reales (#63): gesthor_app con RLS, bloqueo de la empresa y acceso que ignora las inactivas. */
const s = armarSesionesPg();
afterAll(s.cerrarConexiones);
const accesos = new AccesosPg(crearEjecutorIdentidad(s.app));
const ejecutor: EjecutorEmpresa = { ejecutar: (ctx, t) => ejecutarEnEmpresa(s.app, ctx, t) };
const sedes = new GestionarSedes(new RepositorioSedesPg(ejecutor));
const resolver = new ResolverAcceso(accesos);
const PLAYA = '7a000000-0000-4000-8000-000000000001';

let hotel = { empresaId: '', sedeId: '', cuentaId: '' };
const solicitante = async (h = hotel) => {
  const r = await resolver.ejecutar({ ...h, ...CON_CONTRASENA }, h.sedeId, 'sedes.gestionar');
  if (!r.ok) throw new Error(r.error.codigo);
  return { ...h, acceso: r.valor };
};
const codigo = (r: { ok: boolean; error?: { codigo: string } }) => (r.ok ? 'ok' : r.error?.codigo);

beforeAll(async () => {
  const r = await s.registrarCuenta();
  hotel = { empresaId: r.empresaId, sedeId: r.sedeId, cuentaId: r.cuentaId };
});

describe('sedes en PostgreSQL', () => {
  it('el registro guarda el código DIVIPOLA; crear es idempotente y escribe la ciudad derivada', async () => {
    const dueno = await solicitante();
    const lista = await sedes.listar(dueno);
    expect(lista.map((x) => x.municipioCodigo)).toEqual(['76001']);
    const nueva = { sedeId: PLAYA, nombre: 'Playa', municipioCodigo: '47001', rnt: '1234' };
    expect(codigo(await sedes.crear(dueno, nueva))).toBe('ok');
    expect(codigo(await sedes.crear(dueno, nueva))).toBe('ok');
    const { rows } = await s.admin.pool.query<{ ciudad: string; n: number }>(
      `SELECT ciudad, count(*) OVER ()::int AS n FROM sedes WHERE empresa_id = $1 AND id = $2`,
      [hotel.empresaId, PLAYA],
    );
    expect(rows).toEqual([{ ciudad: 'Santa Marta, Magdalena', n: 1 }]);
    const editada = await sedes.editar(dueno, PLAYA, { municipioCodigo: '05001', rnt: null });
    expect(editada.ok && editada.valor).toMatchObject({ municipioCodigo: '05001', rnt: null });
    const eventos = await s.admin.pool.query<{ tipo: string }>(
      `SELECT tipo FROM plataforma.outbox WHERE empresa_id = $1 AND tipo LIKE 'empresas.sede-%' ORDER BY ocurrido_en`,
      [hotel.empresaId],
    );
    expect(eventos.rows.map((e) => e.tipo)).toEqual([
      'empresas.sede-creada',
      'empresas.sede-actualizada',
    ]);
  });

  it('una sede inactiva no da acceso a nadie y conserva sus roles para cuando vuelva', async () => {
    const dueno = await solicitante();
    const rosa = await sembrarMiembro(hotel.empresaId);
    const { rows } = await s.admin.pool.query<{ id: string }>(
      'SELECT id FROM miembros WHERE cuenta_id = $1',
      [rosa],
    );
    const equipo = new CambiarEquipo(new RepositorioEquipoPg(ejecutor));
    const duenoEquipo = await resolver.ejecutar(
      { ...hotel, ...CON_CONTRASENA },
      hotel.sedeId,
      'equipo.gestionar',
    );
    if (!duenoEquipo.ok) throw new Error('sin acceso');
    await equipo.cambiarRoles({ ...hotel, acceso: duenoEquipo.valor }, rows[0]!.id, [
      { sedeId: PLAYA, rol: 'recepcion' },
    ]);
    const deRosa = { cuentaId: rosa, empresaId: hotel.empresaId };
    expect(
      (await accesos.leer({ ...deRosa, ...CON_CONTRASENA }))?.sedes.map((x) => x.sedeId),
    ).toEqual([PLAYA]);
    expect(codigo(await sedes.cambiarEstado(dueno, PLAYA, 'inactiva'))).toBe('ok');
    expect(await accesos.leer({ ...deRosa, ...CON_CONTRASENA })).toBeNull();
    expect(
      (await accesos.leer({ ...hotel, ...CON_CONTRASENA }))?.sedes.map((x) => x.sedeId),
    ).toEqual([hotel.sedeId]);
    expect(codigo(await sedes.cambiarEstado(dueno, hotel.sedeId, 'inactiva'))).toBe(
      'sede.ultima_activa',
    );
    // Cambiar sus roles mientras Playa está inactiva no borra el de Playa; el equipo ya no lo muestra.
    await equipo.cambiarRoles({ ...hotel, acceso: duenoEquipo.valor }, rows[0]!.id, [
      { sedeId: hotel.sedeId, rol: 'mantenimiento' },
    ]);
    expect(
      (await accesos.leer({ ...deRosa, ...CON_CONTRASENA }))?.sedes.map((x) => x.sedeId),
    ).toEqual([hotel.sedeId]);
    expect(codigo(await sedes.cambiarEstado(dueno, PLAYA, 'activa'))).toBe('ok');
    expect(
      (await accesos.leer({ ...deRosa, ...CON_CONTRASENA }))?.sedes.map((x) => x.sedeId).sort(),
    ).toEqual([hotel.sedeId, PLAYA].sort());
  });

  it('desactivar las dos únicas activas a la vez: siempre queda una', async () => {
    const otro = await s.registrarCuenta();
    const h = { empresaId: otro.empresaId, sedeId: otro.sedeId, cuentaId: otro.cuentaId };
    const dueno = await solicitante(h);
    const segunda = '7a000000-0000-4000-8000-0000000000aa';
    await sedes.crear(dueno, { sedeId: segunda, nombre: 'Segunda', municipioCodigo: '05001' });
    const rs = await Promise.all(
      [h.sedeId, segunda].map((id) => sedes.cambiarEstado(dueno, id, 'inactiva')),
    );
    expect(rs.map(codigo).sort()).toEqual(['ok', 'sede.ultima_activa']);
  });

  it('dos sedes con el mismo nombre a la vez: una gana', async () => {
    const dueno = await solicitante();
    const ids = ['7a000000-0000-4000-8000-000000000002', '7a000000-0000-4000-8000-000000000003'];
    const rs = await Promise.all(
      ids.map((sedeId) =>
        sedes.crear(dueno, { sedeId, nombre: 'Montaña', municipioCodigo: '05001' }),
      ),
    );
    expect(rs.map(codigo).sort()).toEqual(['ok', 'sede.nombre_repetido']);
  });

  it('otra empresa no ve ni cambia estas sedes', async () => {
    const otro = await s.registrarCuenta();
    const ajeno = await solicitante({
      empresaId: otro.empresaId,
      sedeId: otro.sedeId,
      cuentaId: otro.cuentaId,
    });
    const suyas = await sedes.listar(ajeno);
    expect(suyas.map((x) => x.sedeId)).toEqual([otro.sedeId]);
    expect(codigo(await sedes.editar(ajeno, PLAYA, { nombre: 'Robada' }))).toBe(
      'sede.no_encontrada',
    );
    expect(codigo(await sedes.cambiarEstado(ajeno, PLAYA, 'inactiva'))).toBe('sede.no_encontrada');
    // Los índices únicos empiezan por empresa_id (ADR-0005): el mismo id en otra empresa es otra sede, así
    // crear nunca revela si un id existe en otro hotel.
    const mismo = await sedes.crear(ajeno, {
      sedeId: PLAYA,
      nombre: 'Playa',
      municipioCodigo: '47001',
    });
    expect(codigo(mismo)).toBe('ok');
  });

  it('gesthor_app no cambia la zona horaria ni las habitaciones', async () => {
    const { rows } = await s.admin.pool.query<{ col: string; puede: boolean }>(
      `SELECT c AS col, has_column_privilege('gesthor_app', 'public.sedes', c, 'UPDATE') AS puede
         FROM unnest(ARRAY['zona_horaria', 'habitaciones', 'nombre', 'municipio_codigo', 'rnt', 'estado']) c`,
    );
    expect(Object.fromEntries(rows.map((r) => [r.col, r.puede]))).toEqual({
      zona_horaria: false,
      habitaciones: false,
      nombre: true,
      municipio_codigo: true,
      rnt: true,
      estado: true,
    });
  });
});
