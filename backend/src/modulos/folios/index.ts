// API pública del módulo de folios, la cuenta de cada reserva (#86). Otros módulos solo pueden importar desde aquí.
export { FoliosModule } from './folios.module';
export {
  CUENTAS_PARA_EL_CIERRE,
  type CuentasParaElCierre,
} from './aplicacion/puertos/cuentas-para-el-cierre';
