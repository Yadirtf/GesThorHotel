import { sql } from 'drizzle-orm';
import { esRolSede } from '../../../compartido/dominio/permisos';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import { registrarEventos } from '../../../compartido/infraestructura/eventos/registrar-eventos';
import type {
  CambiosInvitaciones,
  RepositorioInvitaciones,
} from '../aplicacion/puertos/invitaciones';
import type { EstadoInvitacion, Invitacion } from '../dominio/invitacion';
import { leerMiembro } from './repositorio-equipo-pg';

type FilaInvitacion = {
  id: string;
  nombre: string;
  usuario: string;
  roles: { sedeId: string; rol: string }[];
  estado: EstadoInvitacion;
  vence_en: string | Date;
  reenvios: number;
};

const COLUMNAS = sql`id, nombre, usuario, roles, estado, vence_en, reenvios`;
/** Pendientes que se muestran: vigentes y vencidas (se pueden reenviar). Más de esto no cabe en la pantalla. */
const LIMITE_LISTA = 100;

const aInvitacion = (f: FilaInvitacion): Invitacion => ({
  id: f.id,
  nombre: f.nombre,
  usuario: f.usuario,
  roles: f.roles.flatMap((r) => (esRolSede(r.rol) ? [{ sedeId: r.sedeId, rol: r.rol }] : [])),
  estado: f.estado,
  venceEn: new Date(f.vence_en),
  reenvios: f.reenvios,
});

/**
 * Invitaciones en PostgreSQL (#61 parte B, migraciones 0009 y 0010), con gesthor_app y RLS por empresa. El
 * usuario y el token los manejan funciones de identidad: gesthor_app no ve plataforma.usuarios ni los tokens.
 */
export class InvitacionesPg implements RepositorioInvitaciones {
  constructor(private readonly ejecutor: EjecutorEmpresa) {}

  pendientes(contexto: ContextoEmpresa): Promise<readonly Invitacion[]> {
    return this.ejecutor.ejecutar(contexto, async (tx) => {
      const { rows } = await tx.execute<FilaInvitacion>(sql`
        SELECT ${COLUMNAS} FROM invitaciones WHERE estado = 'pendiente'
         ORDER BY creada_en DESC LIMIT ${LIMITE_LISTA}`);
      return rows.map(aInvitacion);
    });
  }

  gestionar<T>(
    contexto: ContextoEmpresa,
    trabajo: (c: CambiosInvitaciones) => Promise<T>,
  ): Promise<T> {
    return this.ejecutor.ejecutar(contexto, async (tx) => {
      // Una gestión a la vez por empresa: el tope de pendientes no se rompe con peticiones en paralelo. NO KEY
      // UPDATE y no UPDATE: aceptar_invitacion inserta un miembro (su llave toma KEY SHARE de la empresa) con la
      // invitación ya bloqueada; con FOR UPDATE, anular o reenviar esa invitación a la vez acababa en deadlock.
      await tx.execute(
        sql`SELECT 1 FROM empresas WHERE empresa_id = ${contexto.empresaId} FOR NO KEY UPDATE`,
      );
      return trabajo(cambiosEn(tx));
    });
  }
}

function cambiosEn(tx: Transaccion): CambiosInvitaciones {
  return {
    miembro: (miembroId) => leerMiembro(tx, miembroId),
    async sedes() {
      const { rows } = await tx.execute<{ id: string; nombre: string }>(
        sql`SELECT id, nombre FROM sedes WHERE estado = 'activa'`,
      );
      return new Map(rows.map((r) => [r.id, r.nombre]));
    },
    async sinAceptar() {
      const { rows } = await tx.execute<{ cantidad: number }>(
        sql`SELECT count(*)::int AS cantidad FROM invitaciones WHERE estado = 'pendiente'`,
      );
      return rows[0]?.cantidad ?? 0;
    },
    async invitacion(id) {
      const { rows } = await tx.execute<FilaInvitacion>(
        sql`SELECT ${COLUMNAS} FROM invitaciones WHERE id = ${id} FOR UPDATE`,
      );
      return rows[0] ? aInvitacion(rows[0]) : null;
    },
    async reservarUsuario(base, invitacionId) {
      const { rows } = await tx.execute<{ usuario: string }>(
        sql`SELECT plataforma.reservar_usuario(${base}, ${invitacionId}) AS usuario`,
      );
      return rows[0]!.usuario;
    },
    async crear(i) {
      await tx.execute(sql`
        INSERT INTO invitaciones (empresa_id, id, nombre, usuario, roles, creada_por, vence_en)
        VALUES (public.app_empresa_id(), ${i.id}, ${i.nombre}, ${i.usuario}, ${JSON.stringify(i.roles)}::jsonb,
                ${i.creadaPor}, ${i.venceEn.toISOString()})`);
    },
    async renovar(id, venceEn) {
      await tx.execute(sql`UPDATE invitaciones SET vence_en = ${venceEn.toISOString()},
                             reenvios = reenvios + 1 WHERE id = ${id}`);
    },
    async anular(id) {
      await tx.execute(sql`UPDATE invitaciones SET estado = 'anulada' WHERE id = ${id}`);
      await tx.execute(sql`SELECT plataforma.retirar_invitacion(${id})`);
    },
    async emitirToken(id, hash, venceEn) {
      await tx.execute(sql`SELECT plataforma.emitir_token_invitacion(${id}, ${Buffer.from(hash)},
                             ${venceEn.toISOString()})`);
    },
    registrar: (evento) => registrarEventos(tx, [evento]),
  };
}
