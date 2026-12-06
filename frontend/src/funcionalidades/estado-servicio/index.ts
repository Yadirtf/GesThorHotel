// API pública de la funcionalidad "estado del servicio" para otras funcionalidades y rutas.
// Solo tipos de dominio y componentes: la infraestructura se expone en composicion.ts, solo para app/.
export type { EstadoServicio, ResumenEstadoServicio } from './dominio/estado-servicio';
export type { ErrorEstadoServicio } from './dominio/error-estado-servicio';
export type { ConsultarEstadoServicio } from './aplicacion/consultar-estado-servicio';
export { PanelEstadoServicio } from './presentacion/panel-estado-servicio';
