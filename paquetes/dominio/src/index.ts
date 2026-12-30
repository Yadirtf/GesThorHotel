// API pública del dominio compartido. Sin dependencias: corre igual en Node, el navegador y Workers.
export { type ErrorDominio, errorDominio } from './error-dominio.js';
export {
  type Exito,
  type Fallo,
  type Resultado,
  exito,
  fallo,
  mapearResultado,
} from './resultado.js';
export { Dinero, type ErrorDinero, type Moneda } from './dinero/dinero.js';
export { formatearDinero } from './dinero/formatear-dinero.js';
export { type ErrorPorcentaje, Porcentaje, porcentajeDePuntos } from './dinero/porcentaje.js';
export { dividirRedondeando, type ModoRedondeo, REDONDEO_POR_DEFECTO } from './dinero/redondeo.js';
export {
  type ErrorReparto,
  MAX_PARTES,
  repartirEnPartes,
  repartirProporcional,
} from './dinero/reparto.js';
export { repartirPorcentajes } from './dinero/porcentajes-enteros.js';
export { type Fecha, diasEntre, fechaEn, horaEn, leerFecha, sumarDias } from './fecha/fecha.js';
export { finDeRetracto } from './fecha/retracto.js';
export {
  type Documento,
  documentosPosibles,
  finalDe,
  leerDocumento,
  TIPOS_DOCUMENTO,
  type TipoDocumento,
} from './documento-persona.js';
export { leerTelefono } from './telefono.js';
export { leerTextoVisible } from './texto-visible.js';
export { esPinObvio } from './pin.js';
export { type ErrorNit, Nit, digitoVerificacion } from './nit.js';
export {
  type Departamento,
  type Municipio,
  DEPARTAMENTOS,
  lugarDeMunicipio,
  municipioDeNombre,
  municipiosDe,
  nombreLugar,
} from './divipola/divipola.js';
