// API pública de la funcionalidad "companias" (empresas y agencias a las que factura el hotel) para las rutas.
// La infraestructura se expone solo en composicion.ts, para app/.
export type { Compania, CompaniaOpcion } from './dominio/companias';
export { ConPermisoCompanias } from './presentacion/con-permiso-companias';
export type { HechoCompania } from './presentacion/hecho-compania';
export { ElegirCompania } from './presentacion/elegir-compania';
export { PaginaCompanias } from './presentacion/pagina-companias';
export { PaginaCompania } from './presentacion/pagina-compania';
export { useNombreCompania } from './presentacion/use-companias';
export { PaginaNuevaCompania } from './presentacion/pagina-nueva-compania';
