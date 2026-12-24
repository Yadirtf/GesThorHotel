import { z } from 'zod';

import { fallo } from '@gesthor/dominio';

import { ROLES_SEDE } from '@/compartido/dominio/roles';
import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ServicioActividad } from '../aplicacion/puertos/servicio-actividad';
import { type ErrorActividad, TIPOS } from '../dominio/actividad';
import { CAMPOS, VARIANTES } from '../dominio/campos';

const texto = z.string().nullable();
const SIN_DETALLE = {
  referencia: null,
  variante: null,
  huespedId: null,
  roles: [],
  campos: [],
  cambios: [],
};

/** El cliente HTTP exige que coincida exactamente con el contrato generado. */
const esquemaActividad = z.object({
  movimientos: z.array(
    z.object({
      id: z.string(),
      ocurridoEn: z.string(),
      // La API se publica antes que la app: un hecho más nuevo que esta versión no puede tumbar la lista. Lo mismo su detalle.
      tipo: z.enum(TIPOS).catch('otro'),
      autor: z.object({ miembroId: z.string(), nombre: z.string() }).nullable(),
      sede: texto,
      dispositivo: z.enum(['celular', 'computador']).nullable(),
      detalle: z
        .object({
          referencia: texto,
          variante: z.enum(VARIANTES).nullable(),
          huespedId: texto,
          roles: z.array(z.object({ sede: texto, rol: z.enum(ROLES_SEDE) })),
          campos: z.array(z.string()),
          cambios: z.array(
            z.object({ campo: z.enum(CAMPOS), de: texto, antes: texto, despues: texto }),
          ),
        })
        .catch(SIN_DETALLE),
    }),
  ),
  siguiente: texto,
});

function traducir(error: ErrorHttp): ErrorActividad {
  if (error.tipo === 'red' || error.tipo === 'tiempo-agotado') return { tipo: 'sin-conexion' };
  const sinPermiso = error.tipo === 'respuesta' && error.estado === 403;
  return { tipo: sinPermiso ? 'sin-permiso' : 'inesperado' };
}

export const crearServicioActividadHttp = (cliente: ClienteHttp): ServicioActividad => ({
  async consultar(consulta) {
    const r = await cliente.obtener('/api/v1/auditoria', esquemaActividad, { consulta });
    return r.ok ? r : fallo(traducir(r.error));
  },
});
