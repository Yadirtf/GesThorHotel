// API pública de la funcionalidad "acceso" (sedes, rol y sede activa) para las rutas y otras funcionalidades.
// La infraestructura se expone solo en composicion.ts, para app/.
export { estadoModulo } from './dominio/acceso';
export type { MiAcceso, SedeAcceso } from './dominio/acceso';
export { AvisoErrorAcceso, ConAcceso, type AccesoListo } from './presentacion/con-acceso';
export { ConModulo } from './presentacion/con-modulo';
export { PaginaElegirSede } from './presentacion/pagina-elegir-sede';
export { SelectorSede } from './presentacion/selector-sede';
export { useAcceso, useRefrescarAcceso, type EstadoAcceso } from './presentacion/use-acceso';
