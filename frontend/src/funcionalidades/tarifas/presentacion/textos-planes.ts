import { textoDinero } from '@/compartido/ui/dinero-escrito';

import type { AjustesPlan } from '../dominio/planes';

const porciento = (puntos: number): string => `${puntos}\u00a0%`;

/** «10 % menos por noche · $ 20.000 más por persona y noche», en el orden en que se cobra. */
export const reglaPlan = ({ suplemento, descuento }: AjustesPlan): string =>
  [
    ...(descuento === null ? [] : [`${porciento(descuento)} menos por noche`]),
    ...(suplemento ? [`${textoDinero(suplemento)} más por persona y noche`] : []),
  ].join(' · ');

export const textoDescuento = (puntos: number): string => `Descuento del ${porciento(puntos)}`;
