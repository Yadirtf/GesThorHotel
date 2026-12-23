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
export {
  BUSCADOR_HOTELES,
  type BuscadorHoteles,
  type HotelParaOperador,
} from './aplicacion/puertos/hotel-para-operador';
export { SEDE_VENDIBLE, type SedeVendible } from './aplicacion/puertos/sede-vendible';
