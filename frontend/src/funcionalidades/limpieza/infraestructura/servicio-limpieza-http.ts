import { z } from 'zod';

import { fallo, type Resultado } from '@gesthor/dominio';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import { esquemaErrorApi } from '@/compartido/infraestructura/http/error-api';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ServicioLimpieza } from '../aplicacion/puertos/servicio-limpieza';
import { type ErrorLimpieza, ESTADOS } from '../dominio/estado-limpieza';

/** El cliente HTTP exige que coincida exactamente con el contrato generado. */
const esquemaTablero = z.object({
  pisos: z.array(z.object({ pisoId: z.string(), nombre: z.string() })),
  habitaciones: z.array(
    z.object({
      habitacionId: z.string(),
      numero: z.string(),
      pisoId: z.string().nullable(),
      estado: z.enum(ESTADOS),
    }),
  ),
});

const POR_CODIGO: Readonly<Record<string, ErrorLimpieza['tipo']>> = {
  'habitacion.estado_cambio': 'cambio-otro',
  'habitacion.no_encontrada': 'no-esta',
  'habitacion.inactiva': 'no-esta',
};

function traducir(error: ErrorHttp): ErrorLimpieza {
  if (error.tipo === 'red' || error.tipo === 'tiempo-agotado') return { tipo: 'sin-conexion' };
  if (error.tipo === 'formato') return { tipo: 'inesperado' };
  if (error.estado === 403) return { tipo: 'sin-permiso' };
  const analisis = esquemaErrorApi.safeParse(error.cuerpo);
  const codigo = analisis.success ? (analisis.data.codigo ?? '') : '';
  return { tipo: POR_CODIGO[codigo] ?? 'inesperado' };
}

async function convertir<T>(
  respuesta: Promise<Resultado<T, ErrorHttp>>,
): Promise<Resultado<T, ErrorLimpieza>> {
  const r = await respuesta;
  return r.ok ? r : fallo(traducir(r.error));
}

/** Adaptador HTTP del estado de las habitaciones. La sede la pone el cliente en cada petición. */
export const crearServicioLimpiezaHttp = (cliente: ClienteHttp): ServicioLimpieza => ({
  consultar: () => convertir(cliente.obtener('/api/v1/habitaciones/estados', esquemaTablero)),
  cambiar: (habitacionId, estado, estadoVisto) =>
    convertir(
      cliente.reemplazar(
        '/api/v1/habitaciones/{habitacionId}/estado',
        { estado, estadoVisto },
        z.undefined(),
        { parametros: { habitacionId } },
      ),
    ),
});
