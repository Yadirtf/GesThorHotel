import { esquemaErrorApi } from '@/compartido/infraestructura/http/error-api';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ErrorEquipo } from '../dominio/equipo';

/** Códigos de regla del equipo: su mensaje de la API ya está escrito para el personal. */
const REGLAS = new Set([
  'equipo.a_si_mismo',
  'equipo.fuera_de_alcance',
  'equipo.rol_no_permitido',
  'equipo.ultimo_dueno',
  'equipo.reactivar_solo_dueno',
  'equipo.es_dueno',
  'equipo.sede_invalida',
  'equipo.sedes_repetidas',
  'invitaciones.tope',
  'invitaciones.reenvios',
  'invitaciones.sin_roles',
  'invitaciones.no_pendiente',
]);

export function traducirErrorEquipo(error: ErrorHttp): ErrorEquipo {
  if (error.tipo === 'red' || error.tipo === 'tiempo-agotado') return { tipo: 'sin-conexion' };
  if (error.tipo === 'formato') return { tipo: 'inesperado' };
  const analisis = esquemaErrorApi.safeParse(error.cuerpo);
  const cuerpo = analisis.success ? analisis.data : null;
  const codigo = cuerpo?.codigo ?? '';
  if (codigo === 'sede.elegir') return { tipo: 'elegir-sede' };
  if (codigo === 'equipo.miembro_inexistente' || codigo === 'invitaciones.inexistente') {
    return { tipo: 'no-encontrado' };
  }
  if (cuerpo && REGLAS.has(codigo)) return { tipo: 'rechazado', mensaje: cuerpo.mensaje };
  if (error.estado === 400 && cuerpo?.campos) return { tipo: 'datos', campos: cuerpo.campos };
  if (error.estado === 403) return { tipo: 'sin-permiso' };
  if (error.estado === 404) return { tipo: 'no-encontrado' };
  return { tipo: 'inesperado' };
}
