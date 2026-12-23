import type { NombreIcono } from '@/compartido/ui/iconos';
import type { Tono } from '@/compartido/ui/tonos';

import type { Aviso } from '../dominio/avisos';
import type { EstadoLimpieza } from '../dominio/estado-limpieza';

interface AspectoEstado {
  readonly texto: string;
  /** Para los filtros, que hablan de varias. */
  readonly varias: string;
  /** Dentro de una frase: «quedó limpia». */
  readonly enFrase: string;
  readonly icono: NombreIcono;
  readonly tono: Tono;
}

/** Icono, palabra y color: el estado nunca depende solo del color. */
export const ASPECTO: Readonly<Record<EstadoLimpieza, AspectoEstado>> = {
  sucia: {
    texto: 'Sucia',
    varias: 'Sucias',
    enFrase: 'sucia',
    icono: 'escoba',
    tono: 'advertencia',
  },
  limpia: { texto: 'Limpia', varias: 'Limpias', enFrase: 'limpia', icono: 'check', tono: 'info' },
  inspeccionada: {
    texto: 'Inspeccionada',
    varias: 'Inspeccionadas',
    enFrase: 'inspeccionada',
    icono: 'escudo',
    tono: 'exito',
  },
  'fuera-de-servicio': {
    texto: 'Fuera de servicio',
    varias: 'Fuera de servicio',
    enFrase: 'fuera de servicio',
    icono: 'prohibido',
    tono: 'neutro',
  },
};

export function textoSucias(sucias: number, habitaciones: number): string {
  if (sucias === 0) return 'ninguna sucia';
  return `${sucias} ${sucias === 1 ? 'sucia' : 'sucias'} de ${habitaciones}`;
}

const LISTA = new Intl.ListFormat('es-CO');

/** «No se guardaron 5 cambios: 103, 105 y 3 más». */
export function textoSinGuardar(numeros: readonly string[]): string {
  const [unico] = numeros;
  if (numeros.length === 1) return `No se guardó el cambio de la ${unico ?? ''}`;
  const nombradas =
    numeros.length > 3 ? [...numeros.slice(0, 2), `${numeros.length - 2} más`] : numeros;
  return `No se guardaron ${numeros.length} cambios: ${LISTA.format(nombradas)}`;
}

export function textoAviso(aviso: Aviso): string {
  switch (aviso.tipo) {
    case 'hecho': {
      const { numero, nuevo } = aviso.cambio;
      const efecto = nuevo === 'fuera-de-servicio' ? '. Hoy no se vende.' : '';
      return `La ${numero} quedó ${ASPECTO[nuevo].enFrase}${efecto}`;
    }
    case 'deshecho':
      return `La ${aviso.cambio.numero} volvió a estar ${ASPECTO[aviso.cambio.nuevo].enFrase}`;
    case 'cambio-otro': {
      const como = aviso.ahora ? `: está ${ASPECTO[aviso.ahora].enFrase}` : '';
      return `Otra persona cambió la ${aviso.numero} primero${como}. Tu cambio no se guardó.`;
    }
    case 'no-esta':
      return `La ${aviso.numero} ya no está en el inventario.`;
    case 'sin-permiso':
      return `No tienes permiso para ese cambio en la ${aviso.numero}.`;
  }
}

const HORA = new Intl.DateTimeFormat('es-CO', {
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
  timeZone: 'America/Bogota',
});
/** «las 10:42 a. m.» de un instante. Ya termina en punto. */
export function textoALas(instante: number): string {
  const hora = HORA.format(instante);
  return `${/^1:/.test(hora) ? 'la' : 'las'} ${hora}`;
}
