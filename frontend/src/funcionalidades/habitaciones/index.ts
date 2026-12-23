// API pública de la funcionalidad "habitaciones" (pisos, tipos y habitaciones de la sede) para las rutas.
// La infraestructura se expone solo en composicion.ts, para app/.
export type { TipoHabitacion } from './dominio/inventario';
export { ConPermisoHabitaciones } from './presentacion/con-permiso-habitaciones';
export { PaginaAgregarHabitaciones } from './presentacion/pagina-agregar-habitaciones';
export { PaginaHabitaciones } from './presentacion/pagina-habitaciones';
export { PaginaImportar } from './presentacion/importar/pagina-importar';
export { PaginaNuevoTipo } from './presentacion/pagina-nuevo-tipo';
export { PaginaTipo } from './presentacion/pagina-tipo';
export { useInventario } from './presentacion/use-inventario';
