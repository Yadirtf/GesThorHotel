// modulos-solo-por-api-publica: entra a los archivos internos de otro módulo.
import { type Reserva } from '../../reservas/dominio/reserva';

export const facturar = (reserva: Reserva): string => reserva.id;
