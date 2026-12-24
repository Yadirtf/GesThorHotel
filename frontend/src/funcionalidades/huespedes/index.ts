// API pública de la funcionalidad "huespedes" (buscar y registrar a quien llega) para las rutas.
// La infraestructura se expone solo en composicion.ts, para app/.
export { queSeBusca } from './dominio/que-se-busca';
export { ConPermisoHuespedes } from './presentacion/con-permiso-huespedes';
export {
  ElegirHuesped,
  type PropiedadesElegirHuesped,
  type TextosElegir,
} from './presentacion/elegir-huesped';
export { PaginaBuscarHuesped } from './presentacion/pagina-buscar-huesped';
export { PaginaContactoDatos } from './presentacion/pagina-contacto-datos';
export { PaginaCorregirHuesped } from './presentacion/pagina-corregir-huesped';
export { PaginaHuesped } from './presentacion/pagina-huesped';
export { PaginaNuevoHuesped } from './presentacion/pagina-nuevo-huesped';
export { PermisoParaEmpresa } from './presentacion/permiso-para-empresa';
export { PermisoParaFirma } from './presentacion/permiso-para-firma';
export { useBuscarHuespedes } from './presentacion/use-buscar-huespedes';
export { useNumeroBuscado } from './presentacion/use-huespedes';
