// API pública de la funcionalidad "registro de empresa" para las rutas.
// La infraestructura se expone solo en composicion.ts, para app/.
export type { RegistrarEmpresa } from './aplicacion/registrar-empresa';
export type { ErrorRegistro, RegistroCreado } from './dominio/error-registro';
export { PaginaRegistro } from './presentacion/pagina-registro';
