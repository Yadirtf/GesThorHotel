// API pública del módulo de empresas. Otros módulos solo pueden importar desde aquí.
export { EmpresasModule } from './empresas.module';
export {
  EMPRESA_RESPONSABLE,
  type EmpresaResponsable,
} from './aplicacion/puertos/empresa-responsable';
