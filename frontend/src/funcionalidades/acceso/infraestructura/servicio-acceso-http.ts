import { z } from 'zod';

import { esPermiso } from '@/compartido/dominio/roles';
import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import { exito, fallo } from '@gesthor/dominio';

import type { ModuloSede } from '../dominio/acceso';
import type { ServicioAcceso } from '../aplicacion/puertos/servicio-acceso';

/** MiAcceso del contrato: el cliente exige que coincida exactamente. */
export const esquemaMiAcceso = z.object({
  miembroId: z.string().nullable(),
  esDueno: z.boolean(),
  sedes: z.array(
    z.object({
      sedeId: z.string(),
      nombre: z.string(),
      rol: z.enum([
        'administrador',
        'recepcion',
        'ama-de-llaves',
        'camarera',
        'mantenimiento',
        'contador',
        'dueno',
        'soporte',
      ]),
      // La API se publica antes que la app: un permiso que esta versión no conoce se ignora, no la tumba.
      permisos: z.array(z.string()).transform((permisos) => permisos.filter(esPermiso)),
      // Por lo mismo, `modulos` puede faltar si la app se publica antes que la API: entonces no hay opcionales.
      modulos: z
        .array(z.object({ codigo: z.string(), estado: z.string() }))
        .default([])
        .transform((modulos) =>
          modulos.flatMap<{ codigo: string; estado: ModuloSede['estado'] }>(({ codigo, estado }) =>
            estado === 'activo' || estado === 'solo-lectura' ? [{ codigo, estado }] : [],
          ),
        ),
    }),
  ),
});

export function crearServicioAccesoHttp(cliente: ClienteHttp): ServicioAcceso {
  return {
    async consultar() {
      const respuesta = await cliente.obtener('/api/v1/mi-acceso', esquemaMiAcceso);
      if (respuesta.ok) return exito(respuesta.valor);
      const sinRed = respuesta.error.tipo === 'red' || respuesta.error.tipo === 'tiempo-agotado';
      return fallo({ tipo: sinRed ? 'sin-conexion' : 'inesperado' });
    },
  };
}
