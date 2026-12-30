import { exito, fallo, type Resultado } from '@gesthor/dominio';
import type { z } from 'zod';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import { esquemaErrorApi } from '@/compartido/infraestructura/http/error-api';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ServicioCierre } from '../aplicacion/puertos/servicio-cierre';
import type { ErrorCierre, Respuesta } from '../dominio/cierre';
import { aCierre, DatoIlegible, esquemaCierre } from './leer-cierre';

const POR_CODIGO: Readonly<Record<string, ErrorCierre>> = {
  'cierre.cambio': 'cambio',
  'cierre.ya_cerrado': 'ya-cerrado',
  'cierre.nada_por_cerrar': 'nada-por-cerrar',
  'cuenta.requiere_contrasena': 'pide-contrasena',
};
/** Con un 400 o un 409 no guardó nada, aunque no se reconozca por qué. */
const POR_ESTADO: Readonly<Record<number, ErrorCierre>> = {
  400: 'cambio',
  403: 'sin-permiso',
  409: 'cambio',
  429: 'muy-seguido',
};

function traducir(error: ErrorHttp): ErrorCierre {
  if (error.tipo === 'red' || error.tipo === 'tiempo-agotado') return 'sin-conexion';
  if (error.tipo !== 'respuesta') return 'inesperado';
  const cuerpo = esquemaErrorApi.safeParse(error.cuerpo);
  const conocido = cuerpo.success ? POR_CODIGO[cuerpo.data.codigo ?? ''] : undefined;
  return conocido ?? POR_ESTADO[error.estado] ?? 'inesperado';
}

async function leer(
  respuesta: Promise<Resultado<z.infer<typeof esquemaCierre>, ErrorHttp>>,
): Respuesta {
  const r = await respuesta;
  if (!r.ok) return fallo(traducir(r.error));
  try {
    return exito(aCierre(r.valor));
  } catch (error) {
    if (error instanceof DatoIlegible) return fallo('inesperado');
    throw error;
  }
}

const RUTA = '/api/v1/cierre-dia';

export const crearServicioCierreHttp = (cliente: ClienteHttp): ServicioCierre => ({
  ver: () => leer(cliente.obtener(RUTA, esquemaCierre)),
  cerrar: ({ desde, hasta, marcas }) =>
    leer(
      cliente.enviar(
        RUTA,
        {
          desde,
          hasta,
          noLlegaron: marcas.map(({ reservaId, penalidad, conSenales }) => ({
            reservaId,
            penalidadVista: penalidad.aTexto(),
            senalesVistas: conSenales,
          })),
        },
        esquemaCierre,
      ),
    ),
});
