// API pública de la funcionalidad "calendario" (quién está en cada habitación, día por día) para las rutas.
// La infraestructura se expone solo en composicion.ts, para app/.
export type {
  Calendario,
  ErrorCalendario,
  EstadiaCalendario,
  HabitacionCalendario,
  TipoCalendario,
} from './dominio/calendario';
export { leerVista, type VistaCalendario } from './dominio/ventana';
export { SinHabitaciones } from './presentacion/avisos-calendario';
export { PaginaCalendario } from './presentacion/pagina-calendario';
export { quienEs } from './presentacion/textos-calendario';
export { useCalendario } from './presentacion/use-calendario';
