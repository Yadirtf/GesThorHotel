// API pública de la funcionalidad "conversión" (hasta dónde llega quien arma su plan) para las rutas.
// La infraestructura se expone solo en composicion.ts, para app/.
export type { Paso } from './dominio/embudo';
export { useContarPaso } from './presentacion/contexto-conversion';
export { PaginaInteres } from './presentacion/pagina-interes';
