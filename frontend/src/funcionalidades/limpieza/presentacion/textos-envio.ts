import { textoDia } from '@/compartido/dominio/textos-tiempo';

import type { EstadoLimpieza } from '../dominio/estado-limpieza';
import type { Marca } from '../dominio/marcas';

const LISTA = new Intl.ListFormat('es-CO');

/** «101, 102 y 3 más». */
function nombrar(marcas: readonly Marca[]): string {
  const numeros = marcas.map((m) => m.numero);
  return LISTA.format(
    numeros.length > 3 ? [...numeros.slice(0, 2), `${numeros.length - 2} más`] : numeros,
  );
}

export const textoSinSenal = (faltan: number, porLimpiar: boolean, leidoA: string): string => {
  if (faltan === 0) return `Sin señal. Puedes seguir marcando. Ves lo de ${leidoA}`;
  return porLimpiar
    ? `Sin señal. Sigue marcando. ${faltan} por enviar: deja la app abierta.`
    : `Sin señal. ${faltan} por enviar.`;
};

/** Hay señal y el servicio no responde. */
export const textoSinRespuesta = (leidoA: string): string =>
  `No pudimos conectarnos. Puedes seguir marcando. Ves lo de ${leidoA}`;

export const textoServicioCaido = (faltan: number): string =>
  faltan === 1
    ? 'Aún no se ha podido enviar 1. Seguimos intentando.'
    : `Aún no se han podido enviar ${faltan}. Seguimos intentando.`;

export const tituloFaltaEnviar = (faltan: number): string =>
  faltan === 1 ? 'Falta enviar 1 habitación' : `Falta enviar ${faltan} habitaciones`;
export const ANTES_DE_IRTE = 'Antes de irte, abre la app donde haya señal.';

/** Al marcar la última y ya enviada: el título queda arriba, fuera de la vista. */
export const textoTermino = (comoQuedo: string): string => `${comoQuedo}. Terminaste por ahora.`;
/** Al marcar la última: es lo único que se alcanza a ver sin subir. */
export const textoTerminoSinEnviar = (faltan: number): string =>
  `Terminaste. ${faltan === 1 ? 'Falta 1' : `Faltan ${faltan}`} por enviar. Antes de irte, busca señal.`;

export const textoLlegaron = (marcas: readonly Marca[]): string =>
  marcas.length === 1
    ? `Se envió la ${marcas[0]?.numero ?? ''}`
    : `Se enviaron ${marcas.length} habitaciones`;

/** Nada quedó guardado ni enviado. */
export const textoNoQuedo = (numeros: readonly string[]): string =>
  numeros.length === 1
    ? `La ${numeros[0] ?? ''} no quedó guardada. Busca señal y toca Reintentar.`
    : `${numeros.length} habitaciones no quedaron guardadas. Busca señal y toca Reintentar.`;

/** Por qué no se aplicó y qué hacer. `ahora` es como está en la lista; null si no se sabe. */
export function textoRechazo(contadas: readonly Marca[], ahora: EstadoLimpieza | null): string {
  const [marca] = contadas;
  if (!marca) return '';
  const { numero, rechazo, fecha } = marca;
  switch (rechazo) {
    case 'otro-dia':
      return `Lo de ${contadas.length === 1 ? 'la' : 'las'} ${nombrar(contadas)} era del ${textoDia(fecha, fecha)} y no alcanzó a enviarse. Guíate por tu lista de hoy.`;
    case 'no-es-tuya':
      return `La ${numero} ya no está en tu lista. Si la limpiaste, avísale a quien reparte.`;
    case 'sin-permiso':
      return `Ya no puedes marcar habitaciones, y lo de la ${numero} no se envió. Avísale a quien administra tu hotel.`;
    default:
      if (ahora === 'fuera-de-servicio') {
        return `La ${numero} quedó fuera de servicio. No tienes que limpiarla.`;
      }
      if (ahora === 'inspeccionada') {
        return `La ${numero} ya está inspeccionada. No tienes que hacer nada.`;
      }
      return ahora === 'sucia'
        ? `La ${numero} volvió a quedar sucia. Revísala antes de marcarla.`
        : `La ${numero} cambió mientras tanto. Revísala antes de marcarla.`;
  }
}

/** Sirve para quien las marcó y para cualquier otra persona. */
export const textoAlEntrar = (faltan: number): string =>
  faltan === 1
    ? 'Hay 1 habitación por enviar guardada en este celular. Si la marcaste tú, entra y se envía.'
    : `Hay ${faltan} habitaciones por enviar guardadas en este celular. Si las marcaste tú, entra y se envían.`;
