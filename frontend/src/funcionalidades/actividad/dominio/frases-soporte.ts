import { type Contar, fijo } from './verbos';

/** GesThorHotel entró a mirar el hotel para dar soporte (#118). No se dice qué persona fue. */
export const DE_SOPORTE = {
  'identidad.soporte-iniciado': fijo('entró a ver tu hotel, sin poder cambiar nada'),
  'identidad.soporte-terminado': (d) =>
    d.variante === 'vencio' ? 'terminó su visita: se acabó el tiempo' : 'terminó su visita',
} satisfies Record<string, Contar>;
