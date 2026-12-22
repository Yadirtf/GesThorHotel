import { randomUUID } from 'node:crypto';
import type { EjecutorEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutor-empresa';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { crearEjecutorIdentidad } from '../../src/compartido/infraestructura/base-datos/ejecutor-identidad';
import { GestionarInvitaciones } from '../../src/modulos/empresas/aplicacion/gestionar-invitaciones';
import { ResolverAcceso } from '../../src/modulos/empresas/aplicacion/resolver-acceso';
import { retirablesAntesDe } from '../../src/modulos/empresas/dominio/invitacion';
import { AccesosPg } from '../../src/modulos/empresas/infraestructura/accesos-pg';
import { InvitacionesPg } from '../../src/modulos/empresas/infraestructura/invitaciones-pg';
import { PurgaInvitacionesPg } from '../../src/modulos/empresas/infraestructura/purga-invitaciones-pg';
import { tokensInvitacion } from '../../src/modulos/empresas/infraestructura/tokens-invitacion';
import type { armarSesionesPg } from './apoyo-sesiones';
import { CON_CONTRASENA } from './rls/semillas';

type Entorno = ReturnType<typeof armarSesionesPg>;
export type Hotel = Awaited<ReturnType<Entorno['registrarCuenta']>>;

/** Invitar, envejecer invitaciones y purgarlas con los roles de producción (#170). */
export function armarPurgaInvitaciones(s: Entorno) {
  const ejecutor: EjecutorEmpresa = { ejecutar: (ctx, t) => ejecutarEnEmpresa(s.app, ctx, t) };
  const identidad = crearEjecutorIdentidad(s.app);
  const resolver = new ResolverAcceso(new AccesosPg(identidad));
  const gestionar = new GestionarInvitaciones(
    new InvitacionesPg(ejecutor),
    tokensInvitacion,
    randomUUID,
  );
  const repositorio = new PurgaInvitacionesPg(identidad);

  const dueno = async (hotel: Hotel) => {
    const r = await resolver.ejecutar(
      { ...hotel, ...CON_CONTRASENA },
      hotel.sedeId,
      'equipo.gestionar',
    );
    if (!r.ok) throw new Error(r.error.codigo);
    return { cuentaId: hotel.cuentaId, empresaId: hotel.empresaId, acceso: r.valor };
  };

  const invitar = async (hotel: Hotel, nombre: string) => {
    const r = await gestionar.invitar(await dueno(hotel), {
      nombre,
      roles: [{ sedeId: hotel.sedeId, rol: 'recepcion' }],
    });
    if (!r.ok) throw new Error(r.error.codigo);
    return r.valor;
  };

  /** Mueve el vencimiento de la invitación y de su enlace como si hubiera pasado el tiempo. */
  const vencer = async (invitacionId: string, hace: string) => {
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
    const { rows } = await s.admin.pool.query<{
      estado: string;
      enlaces: string;
      usuarios: string;
    }>(
      `SELECT i.estado,
              (SELECT count(*) FROM plataforma.tokens_invitacion t WHERE t.invitacion_id = i.id) AS enlaces,
              (SELECT count(*) FROM plataforma.usuarios u WHERE u.invitacion_id = i.id) AS usuarios
         FROM invitaciones i WHERE i.id = $1`,
      [invitacionId],
    );
    const fila = rows[0];
    return (
      fila && {
        estado: fila.estado,
        enlaces: Number(fila.enlaces),
        usuarios: Number(fila.usuarios),
      }
    );
  };

  const purgar = (lote = 1000) => repositorio.retirarVencidas(retirablesAntesDe(new Date()), lote);

  return { gestionar, dueno, invitar, vencer, estado, purgar, repositorio };
}
