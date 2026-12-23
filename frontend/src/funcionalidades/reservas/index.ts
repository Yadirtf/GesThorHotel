// API pública de la funcionalidad "reservas" (cotizar, reservar, buscar, ver las últimas y cancelar) para las rutas.
// La infraestructura se expone solo en composicion.ts, para app/.
export {
  type HabitacionPosible,
  type Lugar,
  type ReservaPorCambiar,
  seCambia,
  yaEmpezo,
} from './dominio/cambio';
export { AvisoCambio } from './presentacion/aviso-cambio';
export { ConPermisoReservas } from './presentacion/con-permiso-reservas';
export { DialogoCambiar, type HabitacionesPosibles } from './presentacion/dialogo-cambiar';
export { useCambiar } from './presentacion/use-cambiar';
export { EnviosDeReservas } from './presentacion/envios-de-reservas';
export { PaginaNuevaReserva } from './presentacion/pagina-nueva-reserva';
export { PaginaReservas } from './presentacion/pagina-reservas';
export { ReservasDeHuesped } from './presentacion/reservas-de-huesped';
export type { Reserva } from './dominio/reserva';
export { useReservaPorId } from './presentacion/use-reservas';
export { textoFechas } from './dominio/textos-reserva';
export { type HuecoElegido, useReservarHabitacion } from './presentacion/use-reservar-habitacion';
export { useNoLlego } from './presentacion/use-no-llego';
export { useBuscarReserva } from './presentacion/use-buscar-reserva';
