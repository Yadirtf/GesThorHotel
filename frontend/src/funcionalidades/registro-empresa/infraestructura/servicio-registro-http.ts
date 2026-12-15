import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import { esquemaErrorApi } from '@/compartido/infraestructura/http/error-api';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';
import { exito, fallo } from '@gesthor/dominio';

import type { ServicioRegistro } from '../aplicacion/puertos/servicio-registro';
import type { ErrorRegistro } from '../dominio/error-registro';
import { camposConocidos, esquemaRegistroCreado, RUTA_REGISTRO } from './esquemas-registro';

const DEMASIADOS_INTENTOS = 429;
const SATURADO = 503;

/** Adaptador HTTP del puerto: POST /api/v1/empresas/registro con el cuerpo del contrato. */
export function crearServicioRegistroHttp(cliente: ClienteHttp): ServicioRegistro {
  return {
    async registrar(solicitud, verificacion) {
      const cuerpo = verificacion ? { ...solicitud, verificacionHumana: verificacion } : solicitud;
      const respuesta = await cliente.enviar(RUTA_REGISTRO, cuerpo, esquemaRegistroCreado);
      return respuesta.ok ? exito(undefined) : fallo(traducirError(respuesta.error));
    },
  };
}

export function traducirError(error: ErrorHttp): ErrorRegistro {
  switch (error.tipo) {
    case 'red':
    case 'tiempo-agotado':
      return { tipo: 'sin-conexion' };
    case 'formato':
      return { tipo: 'inesperado' };
    case 'respuesta':
      return traducirRespuesta(error.estado, error.cuerpo);
  }
}

function traducirRespuesta(estado: number, cuerpo: unknown): ErrorRegistro {
  if (estado === DEMASIADOS_INTENTOS) return { tipo: 'demasiados-intentos' };
  if (estado === SATURADO) return { tipo: 'saturado' };
  const analisis = esquemaErrorApi.safeParse(cuerpo);
  if (!analisis.success) return { tipo: 'inesperado' };
  if (analisis.data.codigo === 'registro.cerrado') return { tipo: 'cerrado' };
  if (analisis.data.codigo === 'registro.verificacion_fallida') return { tipo: 'verificacion' };
  const campos = camposConocidos(analisis.data.campos);
  return Object.keys(campos).length > 0 ? { tipo: 'campos', campos } : { tipo: 'inesperado' };
}
