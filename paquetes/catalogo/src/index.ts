// API pública del catálogo de módulos (ADR-0011). Solo depende de @gesthor/dominio: corre igual en
// la landing, la consola, la API y los Workers.
// crearCatalogo no se exporta: solo las versiones publicadas en datos/ son catálogos válidos.
export { type Catalogo, type DefinicionCatalogo } from './catalogo.js';
export {
  type BaseLinea,
  type Cotizacion,
  type CotizacionSede,
  type LineaCotizacion,
  cotizarPlan,
} from './cotizar.js';
export {
  CATALOGO_VIGENTE,
  CODIGOS_RETIRADOS,
  VERSIONES,
  catalogoDeVersion,
  catalogoVigenteEn,
} from './datos/versiones.js';
export {
  CODIGO_NUCLEO,
  type CodigoModulo,
  type EstadoModulo,
  type Modulo,
  type PrecioModulo,
  type TipoModulo,
} from './modulo.js';
export { agregarModulo, arrastraAlQuitar, quitarModulo } from './seleccion.js';
export { type ErrorCatalogo } from './validar-catalogo.js';
export {
  type ErrorPlan,
  MAXIMO_HABITACIONES,
  MAXIMO_SEDES,
  type Plan,
  type SedePlan,
} from './validar-plan.js';
