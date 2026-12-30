// API pública del módulo de empresas. Otros módulos solo pueden importar desde aquí.
export { EmpresasModule } from './empresas.module';
// Para el canal en vivo, que no pasa por las guardas HTTP (ADR-0023).
export { ConsultarAccesoASede } from './aplicacion/consultar-acceso-a-sede';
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
export {
  type HotelDeLista,
  LISTA_HOTELES,
  type ListaHoteles,
} from './aplicacion/puertos/lista-hoteles';
export {
  PERSONAL_DE_SEDE,
  type PersonaDeSede,
  type PersonalDeSede,
} from './aplicacion/puertos/personal-de-sede';
export { SEDE_VENDIBLE, type SedeVendible } from './aplicacion/puertos/sede-vendible';
