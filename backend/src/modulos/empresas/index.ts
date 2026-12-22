// API pública del módulo de empresas. Otros módulos solo pueden importar desde aquí.
export { EmpresasModule } from './empresas.module';
export {
  DATOS_LEGALES_EMPRESA,
  type DatosLegalesEmpresa,
} from './aplicacion/puertos/datos-legales-empresa';
