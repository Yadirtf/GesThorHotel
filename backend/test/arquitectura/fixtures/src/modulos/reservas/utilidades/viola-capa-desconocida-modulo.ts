// solo-capas-conocidas-en-modulos: "utilidades" no es una capa.
import { type Reserva } from '../dominio/reserva';

export const ayuda = (reserva: Reserva): string => reserva.id;
