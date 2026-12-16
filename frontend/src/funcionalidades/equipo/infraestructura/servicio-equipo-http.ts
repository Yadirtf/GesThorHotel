import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';

import type { ServicioEquipo, ServicioMiembros } from '../aplicacion/puertos/servicio-equipo';
import { convertir, nada } from './convertir';
import { esquemaEquipo, esquemaRoles, esquemaSinCuerpo } from './esquemas-equipo';
import { crearServicioInvitacionesHttp } from './servicio-invitaciones-http';

/** Adaptador HTTP del equipo y sus invitaciones. La sede activa la pone el cliente en cada petición. */
export function crearServicioEquipoHttp(cliente: ClienteHttp): ServicioEquipo {
  return { ...crearServicioMiembrosHttp(cliente), ...crearServicioInvitacionesHttp(cliente) };
}

function crearServicioMiembrosHttp(cliente: ClienteHttp): ServicioMiembros {
  const delMiembro = (miembroId: string) => ({ parametros: { miembroId } });
  return {
    listar: async () =>
      convertir(await cliente.obtener('/api/v1/equipo', esquemaEquipo), (v) => v.miembros),
    cambiarRoles: async (miembroId, roles) =>
      convertir(
        await cliente.reemplazar(
          '/api/v1/equipo/{miembroId}/roles',
          { roles: [...roles] },
          esquemaRoles,
          delMiembro(miembroId),
        ),
        (v) => v.roles,
      ),
    cambiarDueno: async (miembroId, esDueno) =>
      convertir(
        await cliente.reemplazar(
          '/api/v1/equipo/{miembroId}/dueno',
          { esDueno },
          esquemaSinCuerpo,
          delMiembro(miembroId),
        ),
        nada,
      ),
    cambiarEstado: async (miembroId, estado) =>
      convertir(
        await cliente.enviar(
          estado === 'activo'
            ? '/api/v1/equipo/{miembroId}/reactivar'
            : '/api/v1/equipo/{miembroId}/desactivar',
          undefined,
          esquemaSinCuerpo,
          delMiembro(miembroId),
        ),
        nada,
      ),
  };
}
