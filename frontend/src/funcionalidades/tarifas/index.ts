// API pública de la funcionalidad "tarifas" (precio de la noche y temporadas de la sede) para las rutas.
// La infraestructura se expone solo en composicion.ts, para app/.
export type { Temporada } from './dominio/tarifas';
export { ConPermisoTarifas } from './presentacion/con-permiso-tarifas';
export type { EnlacesPlanes } from './presentacion/lista-planes';
export { PaginaNuevaTemporada } from './presentacion/pagina-nueva-temporada';
export { PaginaNuevoPlan } from './presentacion/pagina-nuevo-plan';
export { PaginaPlan } from './presentacion/pagina-plan';
export { PaginaPrecios } from './presentacion/pagina-precios';
export { PaginaTarifas } from './presentacion/pagina-tarifas';
export { PaginaTemporada } from './presentacion/pagina-temporada';
export { useTarifas } from './presentacion/use-tarifas';
