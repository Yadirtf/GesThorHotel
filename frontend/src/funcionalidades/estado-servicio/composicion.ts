// Composición de la funcionalidad: lo que app/ necesita para construirla e inyectarla.
// ESLint impide que cualquier otra parte importe este archivo.
export { crearConsultarEstadoServicio } from './aplicacion/consultar-estado-servicio';
export { crearRepositorioEstadoServicioHttp } from './infraestructura/repositorio-estado-servicio-http';
export { ProveedorEstadoServicio } from './presentacion/contexto-estado-servicio';
