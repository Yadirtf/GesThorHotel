// API pública del módulo de empresas. Otros módulos solo pueden importar desde aquí.
export { EmpresasModule } from './empresas.module';
export {
  DIRECTORIO_EMPRESA,
  type DirectorioEmpresa,
} from './aplicacion/puertos/directorio-empresa';
export {
  DATOS_LEGALES_EMPRESA,
  type DatosLegalesEmpresa,
} from './aplicacion/puertos/datos-legales-empresa';
export { SEDE_VENDIBLE, type SedeVendible } from './aplicacion/puertos/sede-vendible';
