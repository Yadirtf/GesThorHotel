// API pública del módulo del cierre del día (#109). Otros módulos solo pueden importar desde aquí.
export { CierreDiaModule } from './cierre-dia.module';
export {
  DIAS_CERRADOS,
  type DiasCerrados,
  type LectorDiasCerrados,
} from './aplicacion/puertos/dias-cerrados';
