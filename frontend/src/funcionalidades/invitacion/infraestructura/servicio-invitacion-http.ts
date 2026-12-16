import { z } from 'zod';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import { exito, fallo } from '@gesthor/dominio';

import type { ServicioInvitacion } from '../aplicacion/puertos/servicio-invitacion';
import { traducirErrorInvitacion } from './traducir-error-invitacion';

/** VistaInvitacion e InvitacionAceptada del contrato. */
const esquemaVista = z.object({
  empresa: z.string(),
  nombre: z.string(),
  usuario: z.string(),
  venceEn: z.string(),
  roles: z.array(z.object({ sede: z.string(), rol: z.string() })),
});
const esquemaAceptada = z.object({ usuario: z.string().nullable() });

/** Rutas públicas: si quien abre el enlace tiene otra sesión abierta, su token no viaja aquí. */
const PUBLICA = { publica: true } as const;

/** El token viaja en el cuerpo de un POST, nunca en la URL de la API: no queda en registros ni proxies. */
export function crearServicioInvitacionHttp(cliente: ClienteHttp): ServicioInvitacion {
  return {
    async consultar(token) {
      const r = await cliente.enviar(
        '/api/v1/invitaciones/consultar',
        { token },
        esquemaVista,
        PUBLICA,
      );
      return r.ok
        ? exito({ ...r.valor, venceEn: new Date(r.valor.venceEn) })
        : fallo(traducirErrorInvitacion(r.error));
    },
    async aceptar(aceptacion) {
      const r = await cliente.enviar(
        '/api/v1/invitaciones/aceptar',
        { ...aceptacion },
        esquemaAceptada,
        PUBLICA,
      );
      return r.ok ? exito(r.valor.usuario) : fallo(traducirErrorInvitacion(r.error));
    },
  };
}
