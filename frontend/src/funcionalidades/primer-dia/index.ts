// API pública de la funcionalidad "primer-dia" (qué le falta al hotel para operar, #91) para las rutas.
// La infraestructura se expone solo en composicion.ts, para app/.
export type { Paso } from './dominio/pasos';
export { EnlaceSiguiente } from './presentacion/enlace-siguiente';
export { PrimerDia, type QuienPrepara } from './presentacion/primer-dia';
