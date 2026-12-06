// API pública de la funcionalidad "estado del servicio".
// Fuera de esta carpeta solo se importa desde aquí (lo impone ESLint).
export type { EstadoServicio, ResumenEstadoServicio } from './dominio/estado-servicio';
export type { ErrorEstadoServicio } from './dominio/error-estado-servicio';
export {
  crearConsultarEstadoServicio,
  type ConsultarEstadoServicio,
} from './aplicacion/consultar-estado-servicio';
export { crearRepositorioEstadoServicioHttp } from './infraestructura/repositorio-estado-servicio-http';
export { ProveedorEstadoServicio } from './presentacion/contexto-estado-servicio';
export { PanelEstadoServicio } from './presentacion/panel-estado-servicio';
