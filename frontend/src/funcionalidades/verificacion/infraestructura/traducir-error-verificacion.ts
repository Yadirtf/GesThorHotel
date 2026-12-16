import { esquemaErrorApi } from '@/compartido/infraestructura/http/error-api';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ErrorVerificacion } from '../dominio/verificacion';

const MENSAJE_LIMITE = 'Hiciste muchos intentos seguidos. Espera un minuto y vuelve a intentar';

/** Reglas cuyo mensaje de la API ya está escrito para el personal: se muestra tal cual. */
const REGLAS = new Set([
  'equipo.miembro_no_encontrado',
  'equipo.a_si_mismo',
  'equipo.cuenta_compartida',
  'equipo.sin_verificacion',
]);

/** La respuesta de la API (#176) en términos de la pantalla. Nunca 401: la sesión sigue sirviendo. */
export function traducirErrorVerificacion(error: ErrorHttp): ErrorVerificacion {
  if (error.tipo === 'red' || error.tipo === 'tiempo-agotado') return { tipo: 'sin-conexion' };
  if (error.tipo === 'formato') return { tipo: 'inesperado' };
  const analisis = esquemaErrorApi.safeParse(error.cuerpo);
  const cuerpo = analisis.success ? analisis.data : null;
  const codigo = cuerpo?.codigo ?? '';
  if (codigo === 'cuenta.reautenticacion_invalida') return { tipo: 'identidad' };
  if (codigo === 'cuenta.sin_verificacion') return { tipo: 'sin-verificacion' };
  if (codigo === 'cuenta.codigo_invalido') return { tipo: 'codigo-invalido' };
  if (codigo === 'cuenta.cambio_vencido') return { tipo: 'cambio-vencido' };
  if (cuerpo && REGLAS.has(codigo)) return { tipo: 'rechazado', mensaje: cuerpo.mensaje };
  if (error.estado === 429) {
    return { tipo: 'bloqueada', mensaje: cuerpo?.mensaje ?? MENSAJE_LIMITE };
  }
  if (codigo === 'cuenta.requiere_contrasena' && cuerpo) {
    return { tipo: 'rechazado', mensaje: cuerpo.mensaje };
  }
  if (error.estado === 403) return { tipo: 'sin-permiso' };
  if (error.estado === 503) return { tipo: 'no-disponible' };
  return { tipo: 'inesperado' };
}
