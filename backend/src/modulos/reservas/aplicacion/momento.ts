import { fechaEn, horaEn } from '@gesthor/dominio';
import { ZONA_HOTEL } from '../../../compartido/dominio/zona-hotel';
import type { Momento } from '../dominio/cancelacion';

/** El día y la hora que son en el hotel. */
export const momento = (instante: Date): Momento => ({
  fecha: fechaEn(instante, ZONA_HOTEL),
  hora: horaEn(instante, ZONA_HOTEL),
});
