// Base común de los Workers de borde (ADR-0010). Cada Worker vive en workers/<nombre>/ con sus capas y
// usa esto solo desde infraestructura/, presentacion/ o su composición.
export { crearAppBase, type ErrorBorde } from './app-base.js';
export {
  type ClienteFirmado,
  type ErrorClienteFirmado,
  type OpcionesClienteFirmado,
  type RespuestaNucleo,
  crearClienteFirmado,
} from './cliente-firmado.js';
export { type ErrorConfiguracion, leerOrigenNucleo, leerSecreto } from './configuracion.js';
export { exigirFirma, type OpcionesFirmaEntrante } from './middleware-firma.js';
export {
  type CamposRegistro,
  type NivelRegistro,
  type Registro,
  crearRegistroConsola,
} from './registro.js';
