import { CATALOGO_VIGENTE, type CodigoModulo } from '@gesthor/catalogo';
import type { Fecha } from '@gesthor/dominio';

import { textoDia } from '@/compartido/dominio/textos-tiempo';

import {
  type AvisoModulo,
  conLoQueNecesita,
  type ErrorCortesias,
  type ModuloDeSede,
} from '../dominio/cortesia';

export const nombreModulo = (codigo: CodigoModulo): string =>
  CATALOGO_VIGENTE.buscar(codigo)?.nombre ?? codigo;

/** «Servicios configurables», o vacío si no necesita otro. */
export const loQueNecesita = (codigo: CodigoModulo): string => {
  const [, ...necesita] = codigo ? conLoQueNecesita(codigo) : [];
  return new Intl.ListFormat('es-CO').format(necesita.map(nombreModulo));
};

const COMO = { suscripcion: 'pagado', prueba: 'de prueba', regalo: 'de regalo' } as const;

/** «De prueba hasta el 28 de diciembre». */
export function textoModulo({ estado, origen, ultimoDia }: ModuloDeSede, hoy: Fecha): string {
  const como = COMO[origen];
  if (estado === 'solo-lectura') {
    return `Estuvo ${como}${ultimoDia ? ` hasta el ${textoDia(ultimoDia, hoy)}` : ''}. Ahora solo lectura`;
  }
  const hasta = ultimoDia ? ` hasta el ${textoDia(ultimoDia, hoy)}` : ', sin vencimiento';
  return `${como.charAt(0).toUpperCase()}${como.slice(1)}${hasta}`;
}

/** «Tu prueba de Lavandería en Centro termina el 28 de diciembre». */
export function textoAviso(
  { modulo, origen, tipo, ultimoDia }: AvisoModulo,
  sede: string | null,
  hoy: Fecha,
): string {
  const que = `${origen === 'prueba' ? 'Tu prueba' : 'Tu regalo'} de ${nombreModulo(modulo)}${sede ? ` en ${sede}` : ''}`;
  if (tipo === 'vencido') return `${que} terminó el ${textoDia(ultimoDia, hoy)}`;
  return ultimoDia === hoy ? `${que} termina hoy` : `${que} termina el ${textoDia(ultimoDia, hoy)}`;
}

export function mensajeDe(error: ErrorCortesias): { titulo: string; detalle: string } {
  switch (error.tipo) {
    case 'rechazada':
      return { titulo: 'No se pudo', detalle: `${error.mensaje.replace(/\.$/, '')}.` };
    case 'no-encontrado':
      return {
        titulo: 'No hay ningún hotel con ese NIT',
        detalle: 'Revisa el número con el hotel. Solo aparecen los que ya se registraron.',
      };
    case 'sin-permiso':
      return {
        titulo: 'Esta cuenta ya no administra GesThorHotel',
        detalle: 'Sal y vuelve a entrar con tu contraseña y tu código.',
      };
    case 'sin-sesion':
      return { titulo: 'Tu sesión terminó', detalle: 'Vuelve a entrar para seguir.' };
    case 'sin-respuesta':
      return {
        titulo: 'La respuesta tardó demasiado',
        detalle: 'Vuelve a intentarlo: si ya había quedado, no se da dos veces.',
      };
    case 'sin-conexion':
      return { titulo: 'No hay conexión', detalle: 'Revisa tu internet y vuelve a intentarlo.' };
    case 'inesperado':
      return {
        titulo: 'Algo salió mal de nuestro lado',
        detalle: 'Vuelve a intentarlo en un momento.',
      };
  }
}
