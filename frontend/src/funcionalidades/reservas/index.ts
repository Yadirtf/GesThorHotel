// API pública de la funcionalidad "reservas" (cotizar, reservar, buscar, ver las últimas y cancelar) para las rutas.
// La infraestructura se expone solo en composicion.ts, para app/.
export {
  type HabitacionPosible,
  type Lugar,
  type ReservaPorCambiar,
  seCambia,
  yaEmpezo,
} from './dominio/cambio';
export {
  type PropiedadesPaginaCheckIn,
  PaginaCheckIn,
} from './presentacion/llegada/pagina-check-in';
export { PaginaCambiarHabitacion } from './presentacion/cambio-habitacion/pagina-cambiar-habitacion';
export { puedeCambiarDeHabitacion } from './dominio/cambio-habitacion';
export type { MarcarLimpia } from './presentacion/llegada/seccion-habitacion';
export { PaginaRecibir } from './presentacion/sin-reserva/pagina-recibir';
export { useDuda } from './presentacion/sin-reserva/use-enviar-recibir';
export { useRecibirEn } from './presentacion/sin-reserva/use-recibir';
export { AvisoCambio } from './presentacion/aviso-cambio';
export { ConPermisoReservas } from './presentacion/con-permiso-reservas';
export { DialogoCambiar, type HabitacionesPosibles } from './presentacion/dialogo-cambiar';
export { useCambiar } from './presentacion/use-cambiar';
export { EnviosDeReservas } from './presentacion/envios-de-reservas';
export { PaginaApartar } from './presentacion/apartadas/pagina-apartar';
export { GrupoSinCargar } from './presentacion/grupos/grupo-sin-cargar';
export { PaginaGrupo } from './presentacion/grupos/pagina-grupo';
export { PaginaVenderGrupo } from './presentacion/grupos/pagina-vender-grupo';
export { useGrupo } from './presentacion/grupos/use-grupos';
export { fechasParaAgregar, type GrupoCompleto } from './dominio/grupo';
export { PaginaNuevaReserva } from './presentacion/pagina-nueva-reserva';
export { type ParaQueEmpresa, usePonerEmpresa } from './presentacion/use-poner-empresa';
export {
  leerVistaReservas,
  PaginaReservas,
  type VistaReservas,
  type VistaSinAnticipo,
} from './presentacion/pagina-reservas';
export { ReservasDeHuesped } from './presentacion/reservas-de-huesped';
export { type PasoDeCheckIn, pasoDeCheckIn, tocaSalir } from './dominio/llegada';
export type { Reserva } from './dominio/reserva';
export { claveDeReservas, useReservaPorId } from './presentacion/use-reservas';
export { type GrupoDeReserva, nombreGrupo, quienEs } from './dominio/quien-es';
export { hoyEnElHotel, nocheEnElHotel } from './dominio/estadia';
export { textoFechas } from './dominio/textos-reserva';
export { type HuecoElegido, useReservarHabitacion } from './presentacion/use-reservar-habitacion';
/** Lo que sobrevive al cambiar de pantalla sin escribirse en el equipo. */
export { useEnMemoria } from './presentacion/use-en-memoria';
export { useNoLlego } from './presentacion/use-no-llego';
export { useBuscarReserva } from './presentacion/use-buscar-reserva';
