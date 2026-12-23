import { exito, fallo } from '@gesthor/dominio';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import { esquemaErrorApi } from '@/compartido/infraestructura/http/error-api';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ServicioImportacion } from '../aplicacion/puertos/servicio-importacion';
import type { ErrorImportacion } from '../dominio/importacion';
import { esquemaImportacion, esquemaUltima } from './esquemas-importacion';

const RUTA = '/api/v1/habitaciones/importaciones';
const CELDA = /^filas\.(\d{1,3})\.(?:numero|tipo|piso)$/;

function filasMarcadas(campos: Readonly<Record<string, string>>): ErrorImportacion {
  const filas = Object.entries(campos).flatMap(([campo, mensaje]) => {
    const posicion = CELDA.exec(campo)?.[1];
    if (posicion !== undefined) return [{ posicion: Number(posicion), valor: null, mensaje }];
    // Lo que es de toda la lista (un tope) no tiene posición.
    return campo === 'filas' ? [{ posicion: -1, valor: null, mensaje }] : [];
  });
  return filas.length > 0 ? { tipo: 'filas', filas } : { tipo: 'inesperado' };
}

function traducir(error: ErrorHttp): ErrorImportacion {
  if (error.tipo === 'red' || error.tipo === 'tiempo-agotado') return { tipo: 'sin-conexion' };
  if (error.tipo === 'formato') return { tipo: 'inesperado' };
  const cuerpo = esquemaErrorApi.safeParse(error.cuerpo).data;
  switch (cuerpo?.codigo) {
    case 'importacion.filas_invalidas':
      return filasMarcadas(cuerpo.campos ?? {});
    case 'importacion.en_curso':
      return { tipo: 'en-curso' };
    case 'importacion.nada_por_crear':
      return { tipo: 'ya-existen' };
    case 'importacion.no_encontrada':
      return { tipo: 'no-encontrada' };
    default:
      return { tipo: error.estado === 403 ? 'sin-permiso' : 'inesperado' };
  }
}

/** Adaptador HTTP de la carga de habitaciones. La sede la pone el cliente en cada petición. */
export function crearServicioImportacionHttp(cliente: ClienteHttp): ServicioImportacion {
  return {
    async enviar(importacionId, porCrear) {
      const filas = porCrear.map(({ numero, tipo, piso }) => ({ numero, tipo, piso }));
      const r = await cliente.enviar(RUTA, { importacionId, filas }, esquemaImportacion);
      return r.ok ? r : fallo(traducir(r.error));
    },
    async consultar(importacionId) {
      const r = await cliente.obtener(`${RUTA}/{importacionId}`, esquemaImportacion, {
        parametros: { importacionId },
      });
      return r.ok ? r : fallo(traducir(r.error));
    },
    async ultima() {
      const r = await cliente.obtener(`${RUTA}/ultima`, esquemaUltima);
      return r.ok ? exito(r.valor.importacion) : fallo(traducir(r.error));
    },
  };
}
