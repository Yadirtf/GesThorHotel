// API pública de la funcionalidad "caja": la caja de cada turno (#97).
// La infraestructura se expone solo en composicion.ts, para app/.
export { PaginaCaja } from './presentacion/pagina-caja';
export { PaginaCerrar } from './presentacion/pagina-cerrar';
export { PaginaInformeCaja } from './presentacion/informe/pagina-informe-caja';
export { PaginaCajaDelInforme } from './presentacion/informe/pagina-caja-del-informe';
export { CajaEnInicio } from './presentacion/caja-en-inicio';
export { SeccionAbrirCaja } from './presentacion/seccion-abrir-caja';
export { useEnviarConCaja } from './presentacion/use-enviar-con-caja';
export { type AbrirCaja, useAbrirCaja } from './presentacion/use-abrir-caja';
