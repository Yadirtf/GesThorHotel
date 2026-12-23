import { z } from 'zod';

import { fallo, type Resultado } from '@gesthor/dominio';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import { esquemaErrorApi } from '@/compartido/infraestructura/http/error-api';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ServicioReparto } from '../aplicacion/puertos/servicio-reparto';
import type { ErrorReparto } from '../dominio/reparto';
import { esquemaReparto } from './esquemas-limpieza';

const POR_CODIGO: Readonly<Record<string, ErrorReparto['tipo']>> = {
  'limpieza.otro_dia': 'otro-dia',
  'limpieza.reparto_cambio': 'repartio-otro',
  'limpieza.persona_no_disponible': 'no-disponible',
  'limpieza.habitacion_no_disponible': 'no-disponible',
};

function traducir(error: ErrorHttp): ErrorReparto {
  if (error.tipo === 'red' || error.tipo === 'tiempo-agotado') return { tipo: 'sin-conexion' };
  if (error.tipo === 'formato') return { tipo: 'inesperado' };
  if (error.estado === 403) return { tipo: 'sin-permiso' };
  const analisis = esquemaErrorApi.safeParse(error.cuerpo);
  const codigo = analisis.success ? (analisis.data.codigo ?? '') : '';
  return { tipo: POR_CODIGO[codigo] ?? 'inesperado' };
}

async function convertir<T>(
  respuesta: Promise<Resultado<T, ErrorHttp>>,
): Promise<Resultado<T, ErrorReparto>> {
  const r = await respuesta;
  return r.ok ? r : fallo(traducir(r.error));
}

/** Adaptador HTTP del reparto del día. La sede la pone el cliente en cada petición. */
export const crearServicioRepartoHttp = (cliente: ClienteHttp): ServicioReparto => ({
  consultar: () => convertir(cliente.obtener('/api/v1/limpieza/reparto', esquemaReparto)),
  guardar: (fecha, cambios) =>
    convertir(
      cliente.reemplazar(
        '/api/v1/limpieza/reparto',
        { fecha, cambios: [...cambios] },
        z.undefined(),
      ),
    ),
});
