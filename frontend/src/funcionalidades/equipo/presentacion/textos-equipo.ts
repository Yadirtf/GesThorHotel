import { ETIQUETA_ROL } from '@/compartido/dominio/roles';

import type { AsignacionRol, ErrorEquipo } from '../dominio/equipo';

const FECHA = new Intl.DateTimeFormat('es-CO', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const FECHA_HORA = new Intl.DateTimeFormat('es-CO', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  hour: 'numeric',
  minute: '2-digit',
});

export const fechaCorta = (fecha: Date): string => FECHA.format(fecha);
export const fechaConHora = (fecha: Date): string => FECHA_HORA.format(fecha);

/**
 * «Centro · Recepción», una línea por sede. Una sede que quien mira no conoce (un administrador no ve las
 * demás) aparece como «Otra sede».
 */
export function textoRoles(
  roles: readonly AsignacionRol[],
  nombres: ReadonlyMap<string, string>,
): readonly string[] {
  return roles.map((r) => `${nombres.get(r.sedeId) ?? 'Otra sede'} · ${ETIQUETA_ROL[r.rol]}`);
}

/** Qué decir cuando algo del equipo no salió. Nunca un código ni un «error 403». */
export function mensajeErrorEquipo(
  error: ErrorEquipo,
  sobre: 'persona' | 'invitacion' = 'persona',
): { titulo: string; detalle: string } {
  switch (error.tipo) {
    case 'sin-permiso':
      return {
        titulo: 'Esta sección es de quien administra el equipo',
        detalle: 'Si necesitas cambiar algo de tu equipo, pídeselo al dueño o al administrador.',
      };
    case 'elegir-sede':
      return {
        titulo: 'Elige en qué sede trabajas',
        detalle: 'Entras a varias sedes: elige una arriba y vuelve a intentarlo.',
      };
    case 'no-encontrado':
      if (sobre === 'invitacion') {
        return {
          titulo: 'Esa invitación ya no está pendiente',
          detalle: 'Puede que la hayan aceptado o anulado hace un momento.',
        };
      }
      return {
        titulo: 'Ya no está en tu equipo',
        detalle: 'Puede que alguien la haya quitado hace un momento. Vuelve a la lista del equipo.',
      };
    case 'rechazado':
      return { titulo: 'No se pudo hacer ese cambio', detalle: error.mensaje };
    case 'datos':
      return {
        titulo: 'Revisa lo que escribiste',
        detalle: Object.values(error.campos)[0] ?? 'Hay un dato que no es válido.',
      };
    case 'sin-conexion':
      return {
        titulo: 'No hay conexión',
        detalle:
          'Revisa tu internet y vuelve a intentarlo. No se perdió nada de lo que escribiste.',
      };
    case 'inesperado':
      return {
        titulo: 'Algo falló de nuestro lado',
        detalle: 'Vuelve a intentarlo en unos segundos. Si sigue pasando, escríbenos.',
      };
  }
}
