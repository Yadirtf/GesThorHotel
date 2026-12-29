import { HORA, MINUTO } from '../../../compartido/presentacion/seguridad/limite-por-cuenta';

/** Una sola cuenta para todas las rutas que venden una reserva suelta: otra ruta no da otras veinte. */
export const TOPE_DE_VENTAS = {
  nombre: 'reservas-crear',
  topes: [
    [20, MINUTO],
    [120, HORA],
  ],
} as const;
