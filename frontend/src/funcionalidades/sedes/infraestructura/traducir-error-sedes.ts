import { esquemaErrorApi } from '@/compartido/infraestructura/http/error-api';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { CampoSede, ErroresSede, ErrorSedes } from '../dominio/sede';

/** Reglas de las sedes que no son de un campo: su mensaje de la API ya está escrito para el dueño. */
const REGLAS = new Set([
  'sede.tope_alcanzado',
  'sede.ultima_activa',
  'sede.id_en_uso',
  'sede.fuera_de_alcance',
  'sede.invitaciones_pendientes',
  'sede.con_reservas',
  'sede.con_cajas_abiertas',
  'sede.con_cuentas_por_cobrar',
]);
const CAMPOS: ReadonlySet<string> = new Set<CampoSede>(['nombre', 'municipioCodigo', 'rnt']);

/** Solo los campos del formulario: nada de lo que mande la API fuera de ellos llega a la pantalla. */
function camposDe(campos: Readonly<Record<string, string>>): ErroresSede {
  return Object.fromEntries(Object.entries(campos).filter(([campo]) => CAMPOS.has(campo)));
}

export function traducirErrorSedes(error: ErrorHttp): ErrorSedes {
  if (error.tipo === 'red' || error.tipo === 'tiempo-agotado') return { tipo: 'sin-conexion' };
  if (error.tipo === 'formato') return { tipo: 'inesperado' };
  const analisis = esquemaErrorApi.safeParse(error.cuerpo);
  const cuerpo = analisis.success ? analisis.data : null;
  const codigo = cuerpo?.codigo ?? '';
  if (codigo === 'sede.no_encontrada') return { tipo: 'no-encontrada' };
  if (cuerpo && REGLAS.has(codigo)) return { tipo: 'rechazado', mensaje: cuerpo.mensaje };
  const campos = cuerpo?.campos ? camposDe(cuerpo.campos) : {};
  if (Object.keys(campos).length > 0) return { tipo: 'datos', campos };
  if (error.estado === 403) return { tipo: 'sin-permiso' };
  if (error.estado === 404) return { tipo: 'no-encontrada' };
  return { tipo: 'inesperado' };
}
