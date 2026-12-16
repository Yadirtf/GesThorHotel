import { sql } from 'drizzle-orm';
import type { EjecutorIdentidad } from '../../../compartido/infraestructura/base-datos/ejecutor-identidad';
import type {
  CuentaQueAcepta,
  InvitacionesPublicas,
  ResultadoAceptacion,
  VistaInvitacion,
} from '../aplicacion/puertos/invitaciones-publicas';
import { huella } from './huella';

type FilaVista = {
  empresa: string;
  nombre: string;
  usuario: string;
  vence_en: string | Date;
  roles: { sede: string; rol: string }[];
};

/** Ver y aceptar invitaciones con gesthor_sesion: las funciones fijan la empresa del token y la borran al salir. */
export class InvitacionesPublicasPg implements InvitacionesPublicas {
  constructor(private readonly ejecutor: EjecutorIdentidad) {}

  async ver(token: string): Promise<VistaInvitacion | null> {
    const filas = await this.ejecutor.ejecutar({ cuentaId: null, empresaId: null }, async (tx) => {
      const { rows } = await tx.execute<FilaVista>(
        sql`SELECT * FROM plataforma.ver_invitacion(${huella(token)})`,
      );
      return rows;
    });
    const f = filas[0];
    return f
      ? {
          empresa: f.empresa,
          nombre: f.nombre,
          usuario: f.usuario,
          venceEn: new Date(f.vence_en),
          roles: f.roles,
        }
      : null;
  }

  async aceptar(token: string, cuenta: CuentaQueAcepta): Promise<ResultadoAceptacion> {
    const nueva = cuenta.tipo === 'nueva' ? cuenta : null;
    const filas = await this.ejecutor.ejecutar({ cuentaId: null, empresaId: null }, async (tx) => {
      const { rows } = await tx.execute<{ resultado: string; usuario: string | null }>(sql`
        SELECT resultado, usuario FROM plataforma.aceptar_invitacion(
          ${huella(token)}, ${nueva?.cuentaId ?? null}::uuid, ${nueva?.nombre ?? null},
          ${nueva?.hash ?? null}, ${cuenta.tipo === 'existente' ? cuenta.cuentaId : null}::uuid)`);
      return rows;
    });
    const f = filas[0];
    if (f?.resultado === 'aceptada') return { resultado: 'aceptada', usuario: f.usuario };
    const otros = ['ya_miembro', 'suspendida', 'sin_verificar'] as const;
    const otro = otros.find((r) => r === f?.resultado);
    if (otro) return { resultado: otro };
    return { resultado: 'invalida' };
  }
}
