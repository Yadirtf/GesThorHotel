// API pública de la funcionalidad "actividad" (quién hizo qué en el hotel) para las rutas.
// La infraestructura se expone solo en composicion.ts, para app/.
export { type Filtros, leerFiltros } from './dominio/filtros';
export { PaginaActividad } from './presentacion/pagina-actividad';
