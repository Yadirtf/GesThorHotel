// API pública de la funcionalidad "limpieza" (estado del día de cada habitación, en vivo) para las rutas.
// La infraestructura se expone solo en composicion.ts, para app/.
export { type Filtros, leerFiltros } from './dominio/tablero';
export { PaginaLimpieza } from './presentacion/pagina-limpieza';
