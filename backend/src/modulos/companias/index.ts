// API pública del módulo de compañías (#92). Otros módulos solo pueden importar desde aquí.
export { CompaniasModule } from './companias.module';
export { COMPANIAS_BREVES, type CompaniasBreves } from './aplicacion/puertos/companias-breves';
export { NOMBRES_COMPANIAS, type NombresCompanias } from './aplicacion/puertos/nombres-companias';
export {
  type CompaniaConCredito,
  CREDITO_DE_COMPANIA,
  type CreditoDeCompania,
} from './aplicacion/puertos/credito-de-compania';
export {
  COMPANIAS_CON_CREDITO,
  type CompaniasConCredito,
} from './aplicacion/puertos/companias-con-credito';
