import { createHash, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { EjecutorEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutor-empresa';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { crearEjecutorIdentidad } from '../../src/compartido/infraestructura/base-datos/ejecutor-identidad';
import { GestionarInvitaciones } from '../../src/modulos/empresas/aplicacion/gestionar-invitaciones';
import { ResolverAcceso } from '../../src/modulos/empresas/aplicacion/resolver-acceso';
import { AccesosPg } from '../../src/modulos/empresas/infraestructura/accesos-pg';
import { InvitacionesPg } from '../../src/modulos/empresas/infraestructura/invitaciones-pg';
import { tokensInvitacion } from '../../src/modulos/empresas/infraestructura/tokens-invitacion';
import { componerSesiones } from '../../src/modulos/identidad/infraestructura/componer-sesiones';
import { armarSesionesPg } from './apoyo-sesiones';

/** Purga de invitaciones vencidas y contexto de las funciones públicas de invitación (#170). */
const s = armarSesionesPg();
afterAll(s.cerrarConexiones);
const ejecutor: EjecutorEmpresa = { ejecutar: (ctx, t) => ejecutarEnEmpresa(s.app, ctx, t) };
const resolver = new ResolverAcceso(new AccesosPg(crearEjecutorIdentidad(s.app)));
const gestionar = new GestionarInvitaciones(
  new InvitacionesPg(ejecutor),
  tokensInvitacion,
  randomUUID,
);
const purga = componerSesiones.purga(s.ejecutores);
if (!purga) throw new Error('Sin conexión de gesthor_sesion');

type Hotel = Awaited<ReturnType<typeof s.registrarCuenta>>;
let hotel: Hotel;
beforeAll(async () => {
  hotel = await s.registrarCuenta();
});

const invitar = async (nombre: string) => {
  const r = await resolver.ejecutar(hotel, hotel.sedeId, 'equipo.gestionar');
  if (!r.ok) throw new Error(r.error.codigo);
  const dueno = { cuentaId: hotel.cuentaId, empresaId: hotel.empresaId, acceso: r.valor };
  const enlace = await gestionar.invitar(dueno, {
    nombre,
    roles: [{ sedeId: hotel.sedeId, rol: 'recepcion' }],
  });
  if (!enlace.ok) throw new Error(enlace.error.codigo);
  return enlace.valor;
};

/** Mueve el vencimiento de la invitación y de su enlace como si hubiera pasado el tiempo. */
const vencida = async (invitacionId: string, hace: string) => {
  await s.admin.pool.query(
    `UPDATE invitaciones SET vence_en = now() - $2::interval WHERE id = $1`,
    [invitacionId, hace],
  );
  await s.admin.pool.query(
    `UPDATE plataforma.tokens_invitacion SET vence_en = now() - $2::interval WHERE invitacion_id = $1`,
    [invitacionId, hace],
  );
};

const estado = async (invitacionId: string) => {
  const { rows } = await s.admin.pool.query<{ estado: string; enlaces: string; usuarios: string }>(
    `SELECT i.estado,
            (SELECT count(*) FROM plataforma.tokens_invitacion t WHERE t.invitacion_id = i.id) AS enlaces,
            (SELECT count(*) FROM plataforma.usuarios u WHERE u.invitacion_id = i.id) AS usuarios
       FROM invitaciones i WHERE i.id = $1`,
    [invitacionId],
  );
  const fila = rows[0];
  return (
    fila && { estado: fila.estado, enlaces: Number(fila.enlaces), usuarios: Number(fila.usuarios) }
  );
};

describe('purga de invitaciones vencidas', () => {
  it('anula las vencidas hace más de 30 días y libera su usuario; las recientes siguen pendientes', async () => {
    const vieja = await invitar('Rosa Vieja');
    const reciente = await invitar('Luis Reciente');
    const vigente = await invitar('Ana Vigente');
    await vencida(vieja.invitacionId, '31 days');
    await vencida(reciente.invitacionId, '5 days');
    expect(await purga.invitaciones(1000)).toBeGreaterThanOrEqual(1);
    expect(await estado(vieja.invitacionId)).toEqual({
      estado: 'anulada',
      enlaces: 0,
      usuarios: 0,
    });
    expect(await estado(reciente.invitacionId)).toEqual({
      estado: 'pendiente',
      enlaces: 1,
      usuarios: 1,
    });
    expect(await estado(vigente.invitacionId)).toEqual({
      estado: 'pendiente',
      enlaces: 1,
      usuarios: 1,
    });
    // El usuario liberado se puede volver a reservar: una nueva invitación con el mismo nombre lo recibe.
    const otra = await invitar('Rosa Vieja');
    expect(otra.usuario).toBe(vieja.usuario);
  });

  it('respeta el lote y rechaza uno fuera de rango', async () => {
    const a = await invitar('Marta Lote');
    const b = await invitar('Pedro Lote');
    await vencida(a.invitacionId, '40 days');
    await vencida(b.invitacionId, '40 days');
    expect(await purga.invitaciones(1)).toBe(1);
    expect(await purga.invitaciones(1)).toBe(1);
    await expect(purga.invitaciones(0)).rejects.toThrow();
  });
});

describe('funciones públicas de invitación', () => {
  it('ver_invitacion devuelve el contexto de empresa que traía la transacción', async () => {
    const enlace = await invitar('Sara Contexto');
    const hash = createHash('sha256').update(enlace.token, 'utf8').digest();
    const ajena = randomUUID();
    const cliente = await s.admin.pool.connect();
    try {
      await cliente.query('BEGIN');
      await cliente.query(`SELECT set_config('app.empresa_id', $1, true)`, [ajena]);
      const vista = await cliente.query('SELECT * FROM plataforma.ver_invitacion($1)', [hash]);
      expect(vista.rows).toHaveLength(1);
      const { rows } = await cliente.query<{ v: string }>(
        `SELECT current_setting('app.empresa_id') AS v`,
      );
      expect(rows[0]?.v).toBe(ajena);
    } finally {
      await cliente.query('ROLLBACK');
      cliente.release();
    }
  });
});
