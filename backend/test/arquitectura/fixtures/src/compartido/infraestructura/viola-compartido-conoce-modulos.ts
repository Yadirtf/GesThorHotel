// compartido-no-conoce-modulos: compartido importa un módulo.
import { type Reserva } from '../../modulos/reservas';

export const compartida = (reserva: Reserva): string => reserva.id;
