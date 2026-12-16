// API pública de la funcionalidad "sedes" (crear, editar, desactivar y reactivar sedes) para las rutas.
// La infraestructura se expone solo en composicion.ts, para app/.
export type { Sede } from './dominio/sede';
export { PaginaNuevaSede } from './presentacion/pagina-nueva-sede';
export { PaginaSede } from './presentacion/pagina-sede';
export { PaginaSedes } from './presentacion/pagina-sedes';
export { TarjetaSedesInicio } from './presentacion/tarjeta-sedes-inicio';
