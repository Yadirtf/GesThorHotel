import { esquemaErrorApi } from '@/compartido/infraestructura/http/error-api';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ErrorSesion } from '../dominio/sesion';

const DEMASIADOS_INTENTOS = 429;
const NO_DISPONIBLE = 503;
const MENSAJE_LIMITE = 'Hiciste muchos intentos seguidos. Espera un minuto y vuelve a intentar';

/** Convierte la respuesta de la API (ErrorApi con su código) en el error de la funcionalidad. */
export function traducirErrorSesion(error: ErrorHttp): ErrorSesion {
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

function traducirRespuesta(estado: number, cuerpo: unknown): ErrorSesion {
  const analisis = esquemaErrorApi.safeParse(cuerpo);
  const codigo = analisis.success ? analisis.data.codigo : undefined;
  const mensaje = analisis.success ? analisis.data.mensaje : MENSAJE_LIMITE;
  switch (codigo) {
    case 'sesion.credenciales_invalidas':
      return { tipo: 'credenciales' };
    case 'sesion.codigo_invalido':
      return { tipo: 'codigo-invalido' };
    case 'sesion.desafio_invalido':
    case 'sesion.segundo_factor_activo':
      return { tipo: 'desafio-vencido' };
    case 'pin.incorrecto':
      return { tipo: 'pin-incorrecto' };
    case 'pin.bloqueado':
    case 'pin.dispositivo_bloqueado':
    case 'pin.sin_dispositivo':
      return { tipo: 'pide-contrasena', mensaje };
    case 'sesion.bloqueada':
      return { tipo: 'bloqueada', mensaje };
    case 'sesion.sin_acceso':
      return { tipo: 'sin-acceso', mensaje };
    case 'sesion.elegir_empresa':
      return { tipo: 'elegir-empresa' };
    case 'sesion.reintentar':
      return { tipo: 'reintentar' };
    case 'sesion.invalida':
      return { tipo: 'terminada' };
    case 'sesion.no_configurada':
      return { tipo: 'no-disponible' };
    case 'sesion.verificacion_requerida':
      return { tipo: 'verificacion' };
    case 'servicio.saturado':
      return { tipo: 'saturado' };
  }
  // El límite general por IP responde 429 sin código propio.
  if (estado === DEMASIADOS_INTENTOS) return { tipo: 'bloqueada', mensaje: MENSAJE_LIMITE };
  if (estado === NO_DISPONIBLE) return { tipo: 'no-disponible' };
  if (estado === 401) return { tipo: 'terminada' };
  return { tipo: 'inesperado' };
}
