import { esquemaErrorApi } from '@/compartido/infraestructura/http/error-api';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ErrorTarifas } from '../dominio/tarifas';

/** Campos de los formularios: nada más de lo que mande la API llega a la pantalla. */
const CAMPO =
  /^(?:nombre|desde|hasta|estanciaMinima|suplemento|descuento|precios(?:\.\d{1,2}\.(?:precio|porPersonas(?:\.una|\.adicional\.(?:precio|incluidas))?))?)$/;
/** Códigos de tarifas: su mensaje ya está escrito para quien usa la app. */
const PROPIO = /^(?:tarifa|temporada|plan|convenio)\./;

export function traducirErrorTarifas(error: ErrorHttp): ErrorTarifas {
  if (error.tipo === 'red' || error.tipo === 'tiempo-agotado') return { tipo: 'sin-conexion' };
  if (error.tipo === 'formato') return { tipo: 'inesperado' };
  const analisis = esquemaErrorApi.safeParse(error.cuerpo);
  const cuerpo = analisis.success ? analisis.data : null;
  const campos = Object.entries(cuerpo?.campos ?? {}).filter(([campo]) => CAMPO.test(campo));
  if (campos.length > 0) return { tipo: 'datos', campos: Object.fromEntries(campos) };
  if (error.estado === 404 && !cuerpo?.codigo?.startsWith('convenio.')) {
    const esPlan = cuerpo?.codigo === 'plan.no_encontrado';
    return { tipo: esPlan ? 'plan-no-encontrado' : 'no-encontrado' };
  }
  if (cuerpo && PROPIO.test(cuerpo.codigo ?? '')) {
    return { tipo: 'rechazado', mensaje: cuerpo.mensaje };
  }
  return { tipo: error.estado === 403 ? 'sin-permiso' : 'inesperado' };
}
