// API pública de la funcionalidad "calendario" (quién está en cada habitación, día por día) para las rutas.
// La infraestructura se expone solo en composicion.ts, para app/.
export { leerVista, type VistaCalendario } from './dominio/ventana';
export { PaginaCalendario } from './presentacion/pagina-calendario';
