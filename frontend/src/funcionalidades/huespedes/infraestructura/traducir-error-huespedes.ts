import { esquemaErrorApi } from '@/compartido/infraestructura/http/error-api';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ErrorHuespedes } from '../dominio/huespedes';

/** Campos de los formularios: nada más de lo que mande la API llega a la pantalla. */
const CAMPO = /^(?:texto|nombres|apellidos|telefono|correo|documento\.(?:tipo|numero))$/;
const COMPANIA_NO_SIRVE = new Set(['huesped.compania_archivada', 'huesped.compania_no_encontrada']);
/** Códigos de huéspedes: su mensaje ya está escrito para quien usa la app. */
const PROPIO = /^(?:huesped|autorizacion|contacto)\.|^solicitud\.limite_cuenta$/;

export function traducirErrorHuespedes(error: ErrorHttp): ErrorHuespedes {
  if (error.tipo === 'red' || error.tipo === 'tiempo-agotado') return { tipo: 'sin-conexion' };
  if (error.tipo === 'formato') return { tipo: 'inesperado' };
  const analisis = esquemaErrorApi.safeParse(error.cuerpo);
  const cuerpo = analisis.success ? analisis.data : null;
  const codigo = cuerpo?.codigo ?? '';
  if (codigo === 'huesped.documento_en_uso') return { tipo: 'ya-registrado', huespedId: null };
  // El caso de uso pone cuál: es la que se estaba registrando.
  if (codigo === 'huesped.id_en_uso') return { tipo: 'ya-guardada', huespedId: '' };
  if (codigo === 'huesped.version_vieja') return { tipo: 'cambio-otro' };
  if (COMPANIA_NO_SIRVE.has(codigo)) return { tipo: 'compania-no-sirve' };
  if (codigo === 'autorizacion.version_vieja') return { tipo: 'texto-viejo' };
  const campos = Object.entries(cuerpo?.campos ?? {}).filter(([campo]) => CAMPO.test(campo));
  if (campos.length > 0) return { tipo: 'datos', campos: Object.fromEntries(campos) };
  if (error.estado === 404) return { tipo: 'no-encontrado' };
  if (cuerpo && PROPIO.test(codigo)) return { tipo: 'rechazado', codigo, mensaje: cuerpo.mensaje };
  return { tipo: error.estado === 403 ? 'sin-permiso' : 'inesperado' };
}
