import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';

import type { ServicioInvitaciones } from '../aplicacion/puertos/servicio-equipo';
import type { EnlaceInvitacion } from '../dominio/equipo';
import { convertir, nada } from './convertir';
import { esquemaEnlace, esquemaPendientes, esquemaSinCuerpo } from './esquemas-equipo';

const enlace = (valor: {
  invitacionId: string;
  usuario: string;
  token: string;
  venceEn: string;
}): EnlaceInvitacion => ({ ...valor, venceEn: new Date(valor.venceEn) });

/** Invitaciones del equipo: el token solo llega al crear o regenerar el enlace, nunca al listar. */
export function crearServicioInvitacionesHttp(cliente: ClienteHttp): ServicioInvitaciones {
  const deInvitacion = (invitacionId: string) => ({ parametros: { invitacionId } });
  return {
    pendientes: async () =>
      convertir(await cliente.obtener('/api/v1/equipo/invitaciones', esquemaPendientes), (v) =>
        v.invitaciones.map((i) => ({
          ...i,
          venceEn: new Date(i.venceEn),
          retiraEn: new Date(i.retiraEn),
        })),
      ),
    invitar: async (invitacion) =>
      convertir(
        await cliente.enviar(
          '/api/v1/equipo/invitaciones',
          { nombre: invitacion.nombre, roles: [...invitacion.roles] },
          esquemaEnlace,
        ),
        enlace,
      ),
    reenviar: async (invitacionId) =>
      convertir(
        await cliente.enviar(
          '/api/v1/equipo/invitaciones/{invitacionId}/reenviar',
          undefined,
          esquemaEnlace,
          deInvitacion(invitacionId),
        ),
        enlace,
      ),
    anular: async (invitacionId) =>
      convertir(
        await cliente.enviar(
          '/api/v1/equipo/invitaciones/{invitacionId}/anular',
          undefined,
          esquemaSinCuerpo,
          deInvitacion(invitacionId),
        ),
        nada,
      ),
  };
}
