// Base común de los Workers de borde (ADR-0010). Cada Worker vive en workers/<nombre>/ con sus capas y
// usa esto solo desde infraestructura/, presentacion/ o su composición. El sentido núcleo → Worker
// llegará con su primer uso, junto con un registro de nonces en Durable Objects: la memoria de un
// isolate no sirve para impedir repeticiones.
export { crearAppBase, type ErrorBorde } from './app-base.js';
export {
  type ClienteFirmado,
  type ErrorClienteFirmado,
  type OpcionesClienteFirmado,
  type RespuestaNucleo,
  crearClienteFirmado,
} from './cliente-firmado.js';
export { type ErrorConfiguracion, leerOrigenNucleo, leerSecreto } from './configuracion.js';
export {
  type CamposRegistro,
  type NivelRegistro,
  type Registro,
  crearRegistroConsola,
} from './registro.js';
