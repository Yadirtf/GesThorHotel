import { esquemaErrorApi } from '@/compartido/infraestructura/http/error-api';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ErrorCompanias } from '../dominio/companias';

/** En qué campo se marca cada regla de la API. */
const CAMPO_DE: Readonly<Record<string, string>> = {
  'compania.nit_invalido': 'nit',
  'compania.nit_digito': 'nit',
  'compania.razon_social_invalida': 'razonSocial',
  'compania.correo_invalido': 'correo',
  'compania.sin_contacto': 'correo',
  'compania.telefono_invalido': 'telefono',
  'compania.plazo_invalido': 'plazo',
  'compania.cupo_invalido': 'cupo',
};
const REGLAS = new Set(['compania.id_en_uso', 'compania.tope_alcanzado']);
/** Otra persona la editó o la archivó mientras tanto: se resuelve igual, mirando cómo quedó. */
const CAMBIO_ANTES = new Set(['compania.version_vieja', 'compania.archivada']);

export function traducirErrorCompanias(error: ErrorHttp): ErrorCompanias {
  if (error.tipo === 'red' || error.tipo === 'tiempo-agotado') return { tipo: 'sin-conexion' };
  if (error.tipo === 'formato') return { tipo: 'inesperado' };
  const analisis = esquemaErrorApi.safeParse(error.cuerpo);
  const { codigo = '', mensaje = '' } = analisis.success ? analisis.data : {};
  const campo = CAMPO_DE[codigo];
  if (campo) return { tipo: 'datos', campos: { [campo]: mensaje } };
  if (codigo === 'compania.nit_en_uso' || codigo === 'compania.nit_archivada') {
    return { tipo: 'repetida', archivada: codigo === 'compania.nit_archivada', cual: null };
  }
  if (codigo === 'compania.con_saldo') return { tipo: 'con-saldo' };
  if (CAMBIO_ANTES.has(codigo)) return { tipo: 'cambio-antes' };
  if (REGLAS.has(codigo) || (error.estado === 429 && mensaje))
    return { tipo: 'rechazado', mensaje };
  if (error.estado === 403) return { tipo: 'sin-permiso' };
  if (error.estado === 404) return { tipo: 'no-encontrada' };
  return { tipo: 'inesperado' };
}
