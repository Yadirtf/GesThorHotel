// API pública de la funcionalidad "habitaciones" (pisos, tipos y habitaciones de la sede) para las rutas.
// La infraestructura se expone solo en composicion.ts, para app/.
export type { TipoHabitacion } from './dominio/inventario';
export { ConPermisoHabitaciones } from './presentacion/con-permiso-habitaciones';
export { PaginaAgregarHabitaciones } from './presentacion/pagina-agregar-habitaciones';
export { PaginaHabitaciones } from './presentacion/pagina-habitaciones';
export { PaginaNuevoTipo } from './presentacion/pagina-nuevo-tipo';
export { PaginaTipo } from './presentacion/pagina-tipo';
export { TarjetaHabitacionesInicio } from './presentacion/tarjeta-habitaciones-inicio';
export { useInventario } from './presentacion/use-inventario';
